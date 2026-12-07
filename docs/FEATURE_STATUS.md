# Ayorshiftz feature status

Legend: ✅ built and tested · 🟡 partly built · ⬜ not started

Last verified: 109 automated API tests pass, the Next.js web app builds and lints, and Expo passes lint, type-checking, Expo Doctor, and iOS/Android JavaScript bundle exports.

## Integrations

| Integration | Status | Detail |
| --- | --- | --- |
| PostgreSQL + Row-Level Security | ✅ | 5 migrations. RLS on 12 tenant tables. Runtime role is non-owner. Tested. |
| Redis (rate limits, email scheduler) | ✅ | Used when `REDIS_URL` is set. Falls back to in-memory limits and an in-process timer otherwise. Live-checked: the repeatable `dispatch` job runs. |
| Email (Resend) | 🟡 | Provider adapter, outbox, retries, idempotency, 12 templates. Key accepted by Resend. Not yet sent end-to-end: the test sender only delivers to the account owner's address until a domain is verified. |
| Stripe Billing (test mode) | 🟡 | Checkout for Starter, Professional and Business (prices created in your test account at £49, £149, £299). Webhooks verify signatures and are idempotent. Tests use signed payloads. Not yet tested against Stripe's live webhook delivery, which needs the public endpoint. Enterprise is handled manually. Invoices and dunning emails beyond the three billing emails are not built. |
| Sentry | ✅ | Initialises when `SENTRY_DSN` is set. Unexpected errors are reported; clients get a generic 500. Live-checked: a test event was accepted. |
| Ollama (AI model) | ✅ | Provider calls `/api/chat` with `qwen3.5` and falls back to plain figures if the model is down. See the AI section. |
| Mapbox | ⬜ | Token saved. Used by the web app's site map, which is not built. |
| Firebase / push | ⬜ | Plan documented in `docs/DEPLOY_AWS.md`. Needs a service account key and the Expo app. |
| AWS deployment | 🟡 | Deployed in Stockholm: ECS Fargate, private RDS PostgreSQL, TLS Redis, API Gateway HTTPS, internal ALB, ECR and Secrets Manager. Health/API smoke tests passed. Web/mobile are local projects, not deployed to Vercel/app stores. No cloud model endpoint, live Stripe, backup restore test, or UK-region residency. |

## AI assistant

Read-only. The model never builds queries and cannot change data.

- Five fixed questions, each gated by the caller's permission: active employees, unfilled shifts in the next 24 hours, SIA licences expiring in 30 days, hours worked in the last 7 days, attendance flags in the last 7 days.
- Denied questions return no data.
- The server runs the query under the tenant's row-level security, then passes only that result to the model.
- Every query is written to the audit log (outcome and intent, not the question text).
- If the model fails, the answer is the plain figure with a note.
- Not built: free-form reporting, CV and document extraction, shift suggestions, and the human approval step for AI-generated decisions. These need further design before launch.

## Stage checklist (spec section 28)

| Stage | Scope | Status | Notes |
| --- | --- | --- | --- |
| 1 | Architecture | ✅ | `docs/ARCHITECTURE.md`. |
| 2 | Database schema and tenant isolation | 🟡 | Core tables and RLS tested. Missing: documents, qualifications, incidents, messages, leave, payroll tables. |
| 3 | Authentication, organisations, memberships, RBAC | 🟡 | Register, login, org creation, multi-org membership, role sets, permissions, role-escalation guard, platform admin, rate limits on login, register and join. Missing: email verification, MFA, refresh tokens, session revocation. |
| 4 | Public website and registration | 🟡 | Marketing landing, features, industries, pricing, about, FAQ, contact and draft legal pages; account signup; organisation workspace onboarding; join-link application page. ⬜ Domain verification and production contact/legal details. |
| 5 | Company admin and employee management | 🟡 | Web UI for employee list/search/status visibility, add employee, sites, onboarding settings and subscription overview. API supports employee/site CRUD and audit. ⬜ Departments, branches, documents, certificates, contracts, bulk import, editable employee details and document verification. |
| 6 | Recruitment, invitation links, onboarding | 🟡 | Web UI for join-link creation/copy/revocation, pending applicant review and approval/rejection. Public join page. ⬜ Vacancies, public job boards, CV uploads, interviews, custom pipeline stages and recruitment analytics. |
| 7 | Shifts, scheduling, sites, attendance | 🟡 | Web rota for shift creation and assigning staff; employee shift view; mobile shift view and clock/break actions; own attendance restore endpoint; conflict rules; geofence and late flags; offline mobile event queue. ⬜ Recurring shifts, drag/drop, QR/NFC, timesheet approval/export and supervisor verification. |
| 8 | Supervisor, HR, area manager workflows | 🟡 | Permission-aware web navigation and employee/supervisor role support. ⬜ Leave, sickness, handovers, incidents, and strict area/site-level manager scoping. |
| 9 | Mobile app (Expo) | 🟡 | Expo Router app for sign-in, invitation join, organisation switching, home, shifts, clock/break, profile, SecureStore auth, one-time foreground location and SQLite queue. iOS and Android bundles export successfully. ⬜ Push, documents, leave, messages, builds/signing and store submission. |
| 10 | Email and notifications | 🟡 | Outbox, retries, failure tracking, 12 templates, admin delivery history. ⬜ Webhooks for bounces, scheduled reminders, preferences, unsubscribe, in-app notifications, push. |
| 11 | Subscriptions and platform admin | 🟡 | Plans, trial, licence limits enforced server-side, Stripe checkout and webhooks (test mode), 402/403 write blocking that keeps data, web platform view for organisation status/plan and email history. ⬜ Editable plans in the database, invoices page, verified MRR/churn analytics, announcements. |
| 12 | Client portal, incidents, reports, AI | 🟡 | Web assistant interface (read-only, five permission-gated question types). ⬜ Client portal, incidents and expanded reports. |
| 13 | Security and deployment | 🟡 | 109 API tests (unit, end-to-end with RLS, billing, AI, rate limits, providers). Web builds, typechecks and lints; live browser smoke tests cover signup, organisation setup, site/shift creation, invitation, application approval and assignment. Expo passes Doctor/lint/typecheck and exports iOS/Android bundles. Deployed test API with TLS endpoint. ⬜ Playwright UI suite, physical-device QA, CI pipeline, backup restore test, penetration test, UK-region migration if required. |

## Known gaps to close before launch

- Email verification on registration.
- Refresh tokens and session revocation.
- MFA for platform administrators.
- Stripe live-mode setup, webhook endpoint in production, and live prices.
- Sending domain verified in Resend.
- Legal review: GDPR terms, retention, location-tracking policy.
- Rotate the Stripe secret key and Resend key that were pasted into chat.

## Definition of done (spec section 29)

| Requirement | Status |
| --- | --- |
| Multiple independent organisations can register | ✅ API |
| Organisations have isolated workspaces | ✅ tested (API and RLS) |
| Company administrators manage their organisation | 🟡 settings, invitations, staff, billing |
| Recruitment teams manage applicants | 🟡 Web applicant review and invitation links; vacancy/CV workflows not built |
| HR manages employee records | 🟡 Web list/create/status management; documents and full HR lifecycle not built |
| Area managers manage assigned areas | ⬜ no area scoping |
| Supervisors work as employees and supervise | ✅ permissions tested |
| Workers register through company links | ✅ API |
| Companies generate and revoke links | ✅ API |
| Employees manage their shifts | 🟡 Web/mobile shift view and clock actions; no availability or swaps |
| Supervisors monitor attendance | 🟡 Role/API support and attendance list; no scoped supervisor verification workflow |
| GPS and QR attendance | 🟡 GPS flags built; QR not built |
| Timesheets reviewed and approved | 🟡 computed; approval workflow not built |
| Emails sent and failures tracked | 🟡 tracking tested; live send pending domain |
| Push notifications work | ⬜ |
| Subscription payments work | 🟡 test-mode checkout and webhooks |
| Platform admins manage customers | 🟡 Web platform overview for organisations, plans/status and email history; announcements and full analytics not built |
| Mobile app on iOS and Android | 🟡 Expo app bundles; not store-submitted/device QA complete |
| Web app responsive | 🟡 Responsive marketing and workforce workspace UI |
| Cross-company isolation tested | ✅ |
| Critical security and permission tests pass | ✅ |
| Backup and recovery documented | 🟡 AWS RDS backups described; restore not yet tested |
