# Admin setup

The `/admin` dashboard (platform stats, content-report queue) is protected by Firebase Auth
(email/password) plus an allow-list in Firestore. There is no backend and no client-side secret.

## How it works
- An admin is a non-anonymous Firebase user whose uid has a document `admins/{uid}` in Firestore.
- `firestore.rules` defines `isAdmin()`; `contentReports` read/update and `teachers` list require it.
- Clients cannot write `admins/*`. A signed-in user may read only their own `admins/{uid}` doc
  (the UI uses this to show the dashboard or a "not an admin" screen).
- The UI check is convenience only; Firestore rules are the real enforcement.

## One-time setup (owner)
1. Firebase console > Authentication > Sign-in method: enable **Email/Password**.
2. Authentication > Users > **Add user** (email + strong password). Copy the user's **UID**.
3. Firestore > Data > create collection `admins`, document ID = that UID, any field (e.g. `createdAt`).
4. Deploy the rules: `firebase deploy --only firestore:rules` (project `ludiko-2e197`).
5. Open `/ludiko/admin` and sign in.

Rules changes merged to `main` are deployed by the `firebase-rules` job of the Deploy workflow (needs the
`FIREBASE_DEPLOY_SERVICE_ACCOUNT` secret; see OWNER_TODO.md). To revoke an admin, delete their `admins/{uid}` doc.
Rules are tested against the emulators with `npm run rules:test` (docs/SECURITY.md).

The old `VITE_ADMIN_PIN` is no longer used and can be removed from env/secrets.

## Usage stats ("Statistici de utilizare")

`/admin` has two tabs: **Platformă** (the old stats and the report queue) and **Statistici de utilizare** (lazy-loaded, so
nothing of it is in the app's first bundle). The data is the anonymous telemetry the app sends (`src/telemetry/`, what is
collected: `docs/PRIVACY_DATA_MAP.md` C17, D18, D19). The collection `telemetry` can only be read by an admin (rules
`isAdmin()`), so the tab works for the same account as the rest of `/admin`.

- **Period:** today, 7, 30 or 90 days. The page reads at most 3000 documents (a notice says when more exist) and also the 30 days
  before the period, to tell new devices from returning ones. Everything is aggregated in the browser (`src/telemetry/aggregate.ts`).
- **What you see:** KPIs (devices, new / returning, sessions, average and median session length, pages per session, share of
  installed app, games, errors); a daily chart (devices and sessions); the **access log** (latest 50 visits: start, duration,
  platform, country, language, grade, pages, games; click a device id to filter all its visits); pages (views, total and average
  visible time, exits); games (per type and context: plays, finished %, average time and % correct; memory variants and themes;
  most used skills); learning (evaluations started / completed per subject and grade, verdicts, daily bits, islands, practice,
  exam bands); errors by name and by page; breakdowns (device class, OS, browser, language, country, grade, app build);
  retention (day 1 and day 7 of the devices that were new in the period); an hour x weekday heatmap.
- **CSV export** of the numbers shown (long format: `section,label,metric,value`).
- A device id is a random UUID that is replaced every 30 days: it counts devices, not people, and a returning visitor after a
  month or after clearing the browser data counts as new. Countries are guesses from the time zone.
- **Retention:** 180 days. Run the cleanup from GitHub Actions (task `cleanup-telemetry`, dry run first) or locally:
  `FIREBASE_SERVICE_ACCOUNT="$(cat key.json)" node scripts/privacy/cleanup-telemetry.mjs --dry-run`.
- **Try it without data:** `npm run dev`, open `/dev/usage` (development builds only; seeded fixture data).
- Telemetry is skipped for `/admin` and `/dev/*`, so using this page never adds to the numbers.
