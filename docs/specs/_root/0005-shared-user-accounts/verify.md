# Verify: shared user accounts · spec 0005 · updated 2026-12-05
_Steps derived from spec 0005 acceptance criteria. `/check verify` runs these; `/test` locks the durable ones._

## Commands

- [x] `cd backend && php artisan test tests/Feature/AuthApiTest.php` → all tests pass → AC-2 to AC-5, AC-9
- [x] `POST /api/login` with `device_name: "ios"` → `422` with a `device_name` field error, no token issued → AC-3, AC-9
- [x] `POST /api/login` on web and mobile with the same verified account → two tokens named `web` and `mobile`, abilities exactly `account:read` and `account:logout`, `expires_at` about 30 days out as a UTC timestamp → AC-3, AC-4
- [x] `POST /api/logout` with the mobile token → only the mobile token deleted; the web token still calls `GET /api/user` → AC-5
- [x] Complete a password reset → every token for the account deleted on both platforms → AC-5
- [x] A token past `expires_at` → `GET /api/user` returns `401` → AC-3
- [x] A token missing a required ability → `403` → AC-4, AC-9
- [x] `POST /api/register` with an already registered email → identical generic `202`, no token, no email → AC-9
- [x] Email verification link → `302` to the fixed `WEB_APP_URL` web origin; password reset link `actionUrl` starts with `WEB_APP_URL` → AC-6
- [x] Audit events record `client_label` `web` or `mobile`, from `device_name` on login and the token name on authenticated actions → AC-8

## Acceptance-criteria coverage

- AC-1 covered by spec 0005 data model (no schema change; confirmed in review) · AC-2 covered by the endpoint test step · AC-3 covered by device label, abilities, and expiry steps · AC-4 covered by ability and 403 steps · AC-5 covered by logout and reset revocation steps · AC-6 covered by web origin link steps · AC-7 covered by guest access review (no auth gating code exists; contract only) · AC-8 covered by audit label step · AC-9 covered by the 422, 202, and 403 steps.
