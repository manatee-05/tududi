# Android app pairing

The tududi Android app (separate repository, [manatee-05/tududi-android](https://github.com/manatee-05/tududi-android)) signs in with its own API key. It can get one in three ways, and all three end with a normal `tt_` API key that shows up under Profile, API Keys, named "Android app (device)".

## Email and password

The app uses the same endpoints as the web app, with a cookie jar for that one sign-in: `POST /api/login`, then `POST /api/login/mfa` when two-factor sign-in is on, then `GET /api/csrf-token` and `POST /api/profile/api-keys`. Nothing here is specific to the app. The session is signed out afterwards and only the API key is kept.

## QR code from the web app

Profile, Android app, "Show QR code" calls `POST /api/mobile/pairings` with `server_url` set to the page's origin and base path. The answer holds a one-time `code`, `pair_url` (`tududi://pair?server=...&code=...`) and `qr_svg`. The phone scans the code with the app's scanner or its camera, and the app calls `POST /api/mobile/pairings/redeem` with `{ code, device_name }`.

## SSO and other sign-ins in the browser

For accounts that sign in with an outside identity provider (OIDC), the app opens `/mobile/connect` in a browser tab with `redirect_uri=tududi://auth`, a random `state`, a PKCE `code_challenge` (S256) and `provider=manatee-id`. A signed-out visitor goes straight to that provider's sign-in (`/api/oidc/auth/manatee-id`, this fork's Authentik provider, see `docs/10-oidc-sso.md`), or through `/login` when no provider is named, and comes back. The page then asks "Connect the tududi Android app?", and on Connect calls `POST /api/mobile/pairings` with the challenge. The browser is then sent to `tududi://auth?code=...&state=...` and the app redeems the code with its `code_verifier`.

## Rules

Pairing codes are 32 random bytes, kept in memory as SHA-256 hashes, valid for 5 minutes and usable once. A code made with a PKCE challenge needs the matching verifier, and a wrong verifier burns it. At most 5 codes are pending per user. Making a code asks for the password or 2FA code again when the sign-in is not recent (`requireRecentAuth`), like making an API key, and is closed to the demo account. Redeeming is public and rate limited with the sign-in link limiter. Codes live in the server process, so a restart drops pending ones; tududi runs as a single process, so this needs no shared store.

Public auth endpoints, including redeem, are served under `/api` only: under `/api/v1` the `/api` requireAuth middleware answers first. The app therefore calls everything under `/api`.

## Code

`backend/modules/mobile/` (service and routes), `frontend/components/Mobile/MobileConnect.tsx`, `frontend/components/Profile/tabs/AndroidAppTab.tsx`, `frontend/utils/mobileService.ts`. Tests: `backend/tests/integration/mobile-pairing.test.js`, `frontend/components/Mobile/__tests__/MobileConnect.test.tsx`.
