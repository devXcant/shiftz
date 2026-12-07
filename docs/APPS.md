# Ayorshiftz web and mobile applications

## Web (`web/`)

Next.js 16 App Router. The web app contains:

- Public home, features, industries, pricing, about, FAQ, contact, and draft privacy/terms/cookie pages.
- Account registration, sign-in, company onboarding and public company invite links.
- A responsive organisation workspace: overview, people, sites, rota, applicants, join links, attendance, timesheets, subscription/settings and the read-only assistant.
- A platform administrator view for organisation status/plan and email delivery history.
- Server-side Next.js Route Handlers as a same-origin API proxy. The browser session token is held in an HttpOnly, SameSite cookie; the browser never writes the JWT to local storage.

The interface calls only implemented API endpoints. Pages for unavailable API workflows (documents, leave, incidents, messaging, availability, approvals, client portal) are not represented as working features.

Local run:

```bash
cd web
npm install
cp .env.example .env.local
npm run dev
```

Set `API_URL` to `http://localhost:4000` for a local API, or to the deployed HTTPS API URL. For Vercel, configure `API_URL` and `NEXT_PUBLIC_SITE_URL` as server/build environment variables; never expose database or Stripe secret credentials to the browser.

## Mobile (`mobile/`)

Expo SDK 58, Expo Router, iOS and Android. The app contains:

- Sign-in and organisation-specific invitation join.
- SecureStore for the API token and current organisation selection.
- Worker home, assigned shifts, profile and organisation switching.
- Clock in/out and break events, with a foreground one-time GPS permission request only for clock-in.
- A SQLite outbox for minimum offline event metadata. Location coordinates and auth tokens are deliberately not persisted in the queue; an offline event may be flagged for review after sync. SQLite uses the platform app sandbox but is not SQLCipher-encrypted in the Expo Go build.

No background location tracking is requested. Push notifications, QR/NFC, leave requests, documents, messaging, app-store signing/submission and supervisor verification workflows are not implemented. Before production store builds, decide whether to use SQLCipher for the offline database and test storage behavior on physical devices.

Local run:

```bash
cd mobile
npm install
npx expo start
```

The default API base is the current AWS test API. Override it with `EXPO_PUBLIC_API_URL` in the local environment when needed. Expo Go can run the app for testing. Native store builds and physical-device permission QA remain separate steps.

## Design system

The visual system uses deep navy for operational navigation, a restrained teal for actions/status, a muted lime accent for important action states, and a warm off-white working canvas. Amber flags are used for attention/review, not for automatic negative judgements.

The interface is responsive and role-aware. The API remains the authority for access; hiding a menu item is not treated as an access-control boundary.
