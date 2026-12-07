# Ayorshiftz

Multi-tenant workforce management platform for UK security companies, recruitment agencies, event staffing and facilities management.

> **Status: API, responsive web application and Expo mobile application are built against the current backend routes.**
> Web: marketing pages, secure sign-in, organisation onboarding, role-aware workspace, people, rota, sites, applicants, join links, attendance, timesheets, settings and assistant.
> Mobile: secure sign-in, invite-code join, organisation switching, shifts, clock/break actions, foreground clock-in location check and an offline attendance queue.
> The web app is available locally and the Expo app can be opened in Expo Go; neither frontend has been deployed to Vercel or app stores. The complete master specification still contains backend modules and workflows that are not implemented (for example leave, incidents, messaging, document storage, client portal, push notifications and advanced recruitment). See [docs/FEATURE_STATUS.md](docs/FEATURE_STATUS.md); don't interpret the current UI as those missing systems being available.

**Deployed test API:** `https://x0oflvh2f3.execute-api.eu-north-1.amazonaws.com`  
**Health check:** `https://x0oflvh2f3.execute-api.eu-north-1.amazonaws.com/v1/health`
The current AWS deployment is in Stockholm (`eu-north-1`), not the UK. See [docs/DEPLOY_AWS.md](docs/DEPLOY_AWS.md).
The latest API image includes `GET /v1/orgs/:orgId/attendance/me` for a worker’s own attendance state.

## Repository layout

```
ayorshiftz/
├── api/                 NestJS + Prisma + PostgreSQL backend
│   ├── prisma/          schema.prisma and SQL migrations (0002 contains RLS policies)
│   ├── src/             modules: auth, organisations, invitations, employees, sites,
│   │                    scheduling, attendance, email, platform, subscriptions, common
│   ├── test/            unit and end-to-end suites (tenant isolation, RBAC, onboarding, email, attendance)
│   └── scripts/         local database reset
├── web/                 Next.js 16 public site and organisation workspace
├── mobile/              Expo 58 worker-first app for iOS / Android
└── docs/
    ├── ARCHITECTURE.md  tenancy model, security layers, data flow
    ├── APPS.md          web/mobile setup and current scope
    └── FEATURE_STATUS.md  spec checklist: done / partial / not started
```

## Quick start (local)

Requirements: Node 22+, PostgreSQL 16, npm.

1. Create two databases and a non-owner application role (RLS only applies to non-owner roles):

   ```sql
   CREATE DATABASE ayorshiftz_dev;
   CREATE DATABASE ayorshiftz_test;
   CREATE ROLE ayorshiftz_app LOGIN PASSWORD 'choose-a-password';
   GRANT CONNECT ON DATABASE ayorshiftz_dev, ayorshiftz_test TO ayorshiftz_app;
   ```

2. Configure the API:

   ```bash
   cd api
   cp .env.example .env         # then fill in the values, see below
   npm install
   npm run db:migrate           # applies migrations using DIRECT_DATABASE_URL (owner)
   npm run build
   npm start                    # http://localhost:4000/v1/health
   ```

3. Run the test suite (uses `.env.test` and the `ayorshiftz_test` database):

   ```bash
   npm test
   ```

### Web application

```bash
cd web
npm install
cp .env.example .env.local  # API_URL can be your local API or the deployed API URL
npm run dev                 # http://localhost:3000
```

The browser app proxies API requests through Next.js Route Handlers and keeps the JWT in an HttpOnly, SameSite cookie. The browser does not store bearer tokens in local storage.

### Employee mobile application

```bash
cd mobile
npm install
npx expo start
```

Scan the Expo QR with Expo Go. The mobile app uses `EXPO_PUBLIC_API_URL` (defaults to the deployed test API); set it in a local `.env` if you want to point to a different API. Authentication credentials use `expo-secure-store`. Offline clock events are stored in the app’s SQLite sandbox with location deliberately omitted, then can be manually synced when connectivity returns. A native device build is needed for app-store distribution.

Deployment to AWS (API, RDS, ElastiCache, ECS Fargate and API Gateway) is described in [docs/DEPLOY_AWS.md](docs/DEPLOY_AWS.md).

### Environment variables

| Variable | Purpose |
| --- | --- |
| `DATABASE_URL` | Runtime connection as the **non-owner** `ayorshiftz_app` role. RLS is enforced. |
| `DIRECT_DATABASE_URL` | Owner connection, used only by migrations. |
| `JWT_SECRET` | HS256 signing secret, minimum 32 characters. Never commit a real value. |
| `JWT_EXPIRES_IN_SECONDS` | Access token lifetime (default 3600). |
| `APP_BASE_URL` | Public web app origin, used to build join links such as `/join/ABC123`. |
| `RESEND_API_KEY` | Enables email delivery through Resend. If empty, emails stay `QUEUED` and are never reported as sent. |
| `EMAIL_FROM` | Sender identity for outbound email. |
| `EMAIL_WORKER_INTERVAL_MS` | How often queued email is delivered (0 disables the worker). |
| `REDIS_URL` | Optional. Enables shared rate limits and a single BullMQ email scheduler across instances. |
| `STRIPE_SECRET_KEY` | Stripe secret key (test `sk_test_…` or live). Without it, billing returns 503. |
| `STRIPE_PUBLISHABLE_KEY` | Stripe publishable key (for the web app). |
| `STRIPE_WEBHOOK_SECRET` | Signing secret for `/v1/webhooks/stripe`. Use `stripe listen` locally. |
| `STRIPE_PRICE_STARTER` / `_PROFESSIONAL` / `_BUSINESS` | Stripe price IDs for the paid plans. |
| `OLLAMA_BASE_URL` / `OLLAMA_MODEL` | Local model server for the AI assistant, e.g. `http://localhost:11434` and `qwen3.5`. Optional. |
| `SENTRY_DSN` | Enables error reporting. Optional. |
| `SENTRY_ENVIRONMENT` / `SENTRY_RELEASE` | Labels for Sentry events. Optional. |
| `NEXT_PUBLIC_MAPBOX_TOKEN` | Reserved for a future site map; the current site screen uses address and site records without a map. |

## Main API surface (v1)

| Area | Endpoints |
| --- | --- |
| Auth | `POST /v1/auth/register`, `POST /v1/auth/login`, `GET /v1/auth/me` |
| Organisations | `POST /v1/organisations`, `GET /v1/orgs/:orgId`, `PATCH /v1/orgs/:orgId/settings`, `GET /v1/orgs/:orgId/subscription`, `GET /v1/orgs/:orgId/audit` |
| Invitations | `POST/GET /v1/orgs/:orgId/invitations`, `POST /v1/orgs/:orgId/invitations/:id/revoke` |
| Public join | `GET /v1/join/:code`, `POST /v1/join/:code` |
| Applicants | `GET /v1/orgs/:orgId/memberships/pending`, `POST .../memberships/:id/approve`, `POST .../memberships/:id/reject` |
| Employees | `GET/POST /v1/orgs/:orgId/employees`, `GET/PATCH .../employees/:id`, `GET /v1/orgs/:orgId/me/employee` |
| Sites | `GET/POST /v1/orgs/:orgId/sites`, `POST /v1/orgs/:orgId/clients`, `POST /v1/orgs/:orgId/sites/:siteId/employees` |
| Shifts | `GET/POST /v1/orgs/:orgId/shifts`, `POST .../shifts/:id/assign`, `DELETE .../shifts/:id/assignments/:employeeId`, `GET /v1/orgs/:orgId/me/shifts` |
| Attendance | `POST /v1/orgs/:orgId/attendance/events` (offline batch sync), `GET /v1/orgs/:orgId/attendance`, `GET /v1/orgs/:orgId/attendance/me` (own records only) |
| Timesheets | `GET /v1/orgs/:orgId/timesheets?from&to` |
| Billing | `POST /v1/orgs/:orgId/billing/checkout`, `POST /v1/webhooks/stripe` (Stripe-signed) |
| AI assistant | `POST /v1/orgs/:orgId/assistant/query` (read-only, permission-checked) |
| Platform admin | `GET /v1/platform/organisations`, `PATCH /v1/platform/organisations/:id`, `GET /v1/platform/email`, `POST /v1/platform/email/dispatch` |

Every `/orgs/:orgId/...` route requires a bearer token, an active membership in that organisation, and the permission the route needs. Responses for scheduling conflicts return a `conflicts` array explaining every rule that blocked the change.

## Creating the first platform administrator

Platform administrator status is never granted through the API. Run this as the database owner:

```sql
UPDATE users SET platform_admin = true WHERE email = 'admin@yourcompany.example';
```

## Design rules to keep

- **Tenant data is never filtered only in application code.** Every tenant query runs inside `PrismaService.withContext`, which sets transaction-local RLS variables. PostgreSQL then hides other tenants' rows even if application code forgets a `where`.
- **Money and legal claims are not faked.** Emails are reported as `SENT` only after the provider returns a message id. Attendance flags are review prompts, not findings of misconduct. Document checks are not claimed as verified against any external authority.
- **Subscriptions never delete data.** Expired trials and lapsed subscriptions block writes (HTTP 402) but keep all data readable.

See [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) before changing anything security-related.
