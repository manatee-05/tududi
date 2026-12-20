# Android app pairing

The tududi Android app (separate repository, [manatee-05/tududi-android](https://github.com/manatee-05/tududi-android)) signs in with its own API key. It can get one in three ways, and all three end with a normal `tt_` API key that shows up under Profile, API Keys, named "Android app (device)".

## Email and password

The app uses the same endpoints as the web app, with a cookie jar for that one sign-in: `POST /api/login`, then `POST /api/login/mfa` when two-factor sign-in is on, then `GET /api/csrf-token` and `POST /api/profile/api-keys`. Nothing here is specific to the app. The session is signed out afterwards and only the API key is kept.

## QR code from the web app

Profile, Android app, "Show QR code" calls `POST /api/mobile/pairings` with `server_url` set to the page's origin and base path. The answer holds a one-time `code`, `pair_url` (`tududi://pair?server=...&code=...`) and `qr_svg`. The phone scans the code with the app's scanner or its camera, and the app calls `POST /api/mobile/pairings/redeem` with `{ code, device_name }`.

## SSO and other sign-ins in the browser

For accounts that sign in with an outside identity provider (OIDC), the app opens `/mobile/connect` in a browser tab with `redirect_uri=tududi://auth`, a random `state`, a PKCE `code_challenge` (S256) and `provider=manatee-id`. A signed-out visitor goes straight to that provider's sign-in (`/api/oidc/auth/manatee-id`, this fork's Authentik provider, see `docs/10-oidc-sso.md`), or through `/login` when no provider is named, and comes back. The page then asks "Connect the tududi Android app?", and on Connect calls `POST /api/mobile/pairings` with the challenge. The browser is then sent to `tududi://auth?code=...&state=...` and the app redeems the code with its `code_verifier`.

## Offline sync

The app keeps its own copy of the tasks (a Room database) and works offline: ticking off, adding, renaming, rescheduling and deleting change that copy at once and go into a queue that is sent when the phone is online. Pulls use the normal list endpoints (`GET /api/tasks?type=all|today|upcoming`); pushes use `POST /api/task`, `PATCH /api/task/:uid` and `DELETE /api/task/:uid`.

Tasks made offline carry a `uid` the app picks in the server's own format (15 characters from `0-9a-z` without `l` and `o`, see `backend/utils/uid.js`). `POST /api/task` keeps it, and when the same uid arrives again (a retry after the first answer was lost) it answers 200 with the task already made instead of creating a copy. A uid that belongs to another user's task gets 409, and one in the wrong format 400. A server without this change ignores the field and picks its own uid, which the app then adopts, but a retry there can make a duplicate.

Before an update the app reads the task with `GET /api/task/:uid` and merges field by field: fields the server still has at their old value get the phone's value, fields nobody else touched never conflict, and when both sides changed the same field the later edit wins, comparing the phone's edit time with `updated_at`. A 404 means the task was deleted on the server, and the phone's change is dropped.

## Rules

Pairing codes are 32 random bytes, kept in memory as SHA-256 hashes, valid for 5 minutes and usable once. A code made with a PKCE challenge needs the matching verifier, and a wrong verifier burns it. At most 5 codes are pending per user. Making a code asks for the password or 2FA code again when the sign-in is not recent (`requireRecentAuth`), like making an API key, and is closed to the demo account. Redeeming is public and rate limited with the sign-in link limiter. Codes live in the server process, so a restart drops pending ones; tududi runs as a single process, so this needs no shared store.

Public auth endpoints, including redeem, are served under `/api` only: under `/api/v1` the `/api` requireAuth middleware answers first. The app therefore calls everything under `/api`.

## Code

`backend/modules/mobile/` (service and routes), `frontend/components/Mobile/MobileConnect.tsx`, `frontend/components/Profile/tabs/AndroidAppTab.tsx`, `frontend/utils/mobileService.ts`. Client uids on create: `backend/modules/tasks/routes.js` (`respondWithExistingTask`), tested in `backend/tests/integration/tasks-client-uid.test.js`. Tests: `backend/tests/integration/mobile-pairing.test.js`, `frontend/components/Mobile/__tests__/MobileConnect.test.tsx`.
