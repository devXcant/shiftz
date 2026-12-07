# Ayorshiftz architecture

## 1. Shape of the system

A modular monolith (NestJS) on PostgreSQL. Modules are separated by folder and by service boundary so they can be split later. Background work runs through a transactional outbox that is currently drained by an in-process worker. Redis and BullMQ are planned for scale, not required yet.

```
Client (web / mobile, planned)
        │  HTTPS, bearer JWT
        ▼
NestJS API  /v1
  ├─ JwtAuthGuard        authenticates every request (global)
  ├─ TenantGuard         enforces membership, permissions and subscription (global, fail-closed)
  ├─ Feature modules     auth, organisations, invitations, employees, sites,
  │                      scheduling, attendance, platform
  ├─ EmailService        transactional outbox + provider adapter + retries
  └─ PrismaService       withContext(): sets RLS session variables per transaction
        │
        ▼
PostgreSQL
  ├─ tables carry organisation_id; RLS policies filter by app.current_org
  └─ SECURITY DEFINER function resolve_invitation() for public join links
```

## 2. Tenancy

Each organisation is a tenant. Its id is the `:orgId` in every tenant route (`/v1/orgs/:orgId/...`).

Three independent layers stop cross-tenant access:

1. **Membership check (TenantGuard).** The caller must hold an `ACTIVE` membership in `:orgId`. Otherwise the response is `403`, and the existence of the organisation is not revealed to outsiders.
2. **Permission check (TenantGuard + `@RequirePermissions`).** Permissions come from the membership's role set, so a supervisor who is also a worker holds both sets.
3. **Row-Level Security (PostgreSQL).** The runtime connects as `ayorshiftz_app`, a non-owner role, so RLS applies. Each tenant table has a policy `organisation_id = app_current_org()`. A query made without tenant context returns no rows (default deny). The test suite checks this directly.

Context is set with `set_config(..., is_local = true)` at the start of each transaction (`PrismaService.withContext`). It cannot leak to another request through connection pooling.

### Cross-tenant helpers

Three RLS variables exist:

| Variable | Set by | Meaning |
| --- | --- | --- |
| `app.current_org` | every tenant request | the active organisation |
| `app.current_user` | every authenticated request | the signed-in user; lets them see their own memberships across organisations |
| `app.system` | background jobs and platform-admin routes only | bypasses tenant filters; each use is code-reviewed |

`organisations` is readable for the active tenant, and for any organisation the user is a member of (migration `0004`). Other organisation rows stay hidden.

### Public join links

An invitation code identifies the tenant before any tenant context exists. `resolve_invitation(code)` is a narrow `SECURITY DEFINER` function that returns only the fields needed to render a join page. It cannot list invitations. Accepting an invitation then runs inside the tenant's context.

### Multi-organisation users

One `users` row can have many `memberships`. Each organisation keeps its own employee record, shifts, attendance and permissions. Nothing about a person's employment in one company is visible in another.

## 3. Roles and permissions

Roles are a set on each membership (`OWNER, ADMIN, HR, RECRUITER, AREA_MANAGER, SUPERVISOR, WORKER, CLIENT`). Permissions are derived from roles in `src/common/permissions.ts`.

Rules:

- Only an `OWNER` can grant `OWNER` or `ADMIN` (`canGrantRoles`).
- Platform administrators are a flag on the user, outside every organisation. Their routes check the flag and run in the system context, and they return metadata and counts, never employee documents.
- Supervisors are not a separate account type. They are `WORKER` + `SUPERVISOR`.

## 4. Invitations and onboarding

- Invitation codes are 10 characters from an unambiguous alphabet, generated with `crypto.randomBytes`.
- Options: roles, optional site, `maxUses` (1 for single-use), `expiresInHours`, and revocation.
- Acceptance claims a use with a single conditional `UPDATE ... WHERE uses < max_uses AND not expired AND not revoked`. Two simultaneous requests cannot both claim the last use.
- The organisation's `onboardingPolicy` decides whether a worker joins as `ACTIVE` (direct) or `PENDING_APPROVAL` (HR approval). Management invitations are active immediately.
- A worker-type membership creates an employee record: `APPLICANT` while pending, `PENDING_ONBOARDING` once active.

## 5. Scheduling

Assignment runs a pure rules engine (`src/scheduling/rules.ts`) and blocks the assignment with a `409` listing every conflict:

- `OVERLAP` with another shift for the same employee
- `REST_PERIOD` below the configured minimum (default 11 hours, Working Time Regulations)
- `WEEKLY_HOURS` above the configured maximum (default 48 paid hours, ISO week in UTC)
- `LICENCE_EXPIRED` when an SIA licence expires before the shift ends
- `SHIFT_FULL` when the required headcount is met

There is no automatic allocation. Conflicts are shown to a manager, who decides.

## 6. Attendance

Clock events are sent as batches, which is how an offline device syncs.

- Every event has a `clientEventId` unique per organisation. Re-sending a batch returns `duplicate` and never double-records.
- Each event is validated against the employee's event history (state machine): no double clock-in, no clock-out without clock-in, breaks must sit inside a shift. Invalid events are returned as `rejected` with a reason and are not stored.
- Clock-in requires an assigned shift. Events more than 5 minutes in the future, or more than 14 days old, are rejected.
- Flags (`LATE`, `OUTSIDE_GEOFENCE`, `MISSING_LOCATION`, `LOW_ACCURACY`) are stored as review prompts. A poor GPS fix is not treated as a violation: accuracy is subtracted from the distance before the geofence check.
- Timesheets are computed from the stored events (worked time, breaks, daily overtime over 8 hours, and anomalies such as an open clock-in). Anomalies are listed, not silently corrected.
- Location is only collected with a clock event. The system does not track employees between events.

## 7. Email

The email system is a **transactional outbox**.

1. A business change and its email are inserted in the same database transaction. An email exists only if the change committed.
2. Each email has an `idempotencyKey` that is unique in the database. Re-enqueueing the same business event is a no-op.
3. The worker claims each due message with an optimistic update (`attempts` must match), so several workers can run safely.
4. The provider call (Resend, with the `Idempotency-Key` header) is the only thing that moves a message to `SENT`, and only with a provider message id.
5. Failures back off exponentially (2 min, 4 min, ... capped at 6 h). After 5 attempts the message becomes `FAILED` and stays visible to administrators.
6. Without `RESEND_API_KEY`, messages stay `QUEUED` with a clear `lastError`. The system never claims delivery it has not confirmed.

Templates are rendered on the server. Every user-supplied value is HTML-escaped. Brand colours are validated. The organisation's name and colour appear in the header of every email.

Not yet built: delivery webhooks (bounce and complaint handling), unsubscribe handling for non-essential mail, and template editing by platform administrators.

## 8. Subscriptions

- A new organisation starts with a 14-day trial (`TRIAL`).
- `isWritable`: `ACTIVE`, `PAST_DUE` (grace), or an unexpired trial allow writes. Otherwise writes return **402**.
- `SUSPENDED` and `CANCELLED` block the whole organisation (**403**), and the platform administrator sets this.
- Reads stay available in every state. Nothing is deleted.
- Licensed employees (`ACTIVE`, `PENDING_ONBOARDING`, `ON_LEAVE`, `SUSPENDED`) count against the plan limit. Creating or activating one beyond the limit returns **402**. Applicants do not count.
- Billing routes carry `@AllowInactiveSubscription()` so a lapsed organisation can still pay.

Stripe is not connected. Plan prices and limits are constants in `src/subscriptions/plans.ts`. Moving them to a database table editable by platform administrators, and connecting Stripe Billing, are required before launch.

## 9. Audit trail

Sensitive writes (organisation settings, invitations, employee status changes, applicant decisions, shift assignments, platform actions) are recorded in `audit_logs` in the same transaction. Administrators read them per organisation via `GET /orgs/:orgId/audit`.

## 10. Testing approach

- **Unit tests** for pure rules: scheduling conflicts, geofence maths, clock state machine, timesheets, role derivation, invitation states, password hashing, email escaping.
- **End-to-end tests** against real PostgreSQL with RLS enabled and the non-owner role: tenant isolation (including direct database checks with no tenant context), RBAC, role escalation, subscriptions, platform administration, invitation lifecycle, scheduling, offline attendance sync, timesheets, email delivery states.

Run with `npm test` from `api/`. The suite is repeatable across runs.

## 11. Known limits of this version

- No email verification step for new accounts yet.
- No rate limiting on login or public join endpoints. Add before launch.
- JWTs are stateless; there is no server-side revocation list or refresh-token rotation yet.
- Week and day boundaries for scheduling and timesheets use UTC. Europe/London handling is needed before launch.
- The employee list is organisation-wide for anyone with `employees.read`. Area-level and site-level scoping is not enforced yet.
