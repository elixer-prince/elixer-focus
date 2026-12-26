# Verify: web authentication · spec 0016 · updated 2026-11-29

_Steps derived from spec 0016 acceptance criteria. `/check verify` runs these; `/test` locks the durable ones._

## UI / manual

### Acceptance criteria

- [ ] As a guest, visit `/`, `/my/tasks`, and a settings route. Confirm each remains usable and no local data is changed or transferred → AC-1
- [ ] Open `/auth/login`, `/auth/signup`, `/auth/verify-email`, `/auth/forgot-password`, and `/auth/reset-password` directly. Confirm the shared centered layout, home link, page title, shared form controls, and visible field errors → AC-2
- [ ] Submit signup with missing fields, invalid email, an 11 character password, a 129 character password, and mismatched confirmation. Confirm field errors appear beside their fields, then submit valid input → AC-3
- [ ] Submit signup using both a new and an existing address. Confirm the same generic accepted response, no token, the check your email page, and resend behavior within and outside the one minute cooldown → AC-4
- [ ] Use valid, repeated, already verified, invalid, and expired verification links. Confirm success pre-fills login without signing in, and failures use the generic resend state → AC-5
- [ ] Sign in with a verified account, invalid credentials, and correct credentials for an unverified account. Confirm the display name, generic 401, and verification resend action respectively → AC-6
- [ ] Reload with a valid token, then try an invalid token and a network failure. Confirm public routes remain usable, only 401 clears the token, and network recovery retries on `online` → AC-7
- [ ] Start login from an internal page with query and hash. Confirm sign in returns there, absent or unsafe state returns to `/`, and an already signed in user opening login or signup returns to the current public page → AC-8
- [ ] Sign out and confirm local state clears immediately, the current token is revoked, other tabs update, and a failed revoke shows a warning without redirecting → AC-9
- [ ] Request recovery for unknown, unverified, and verified addresses, then use valid and expired reset links. Confirm generic responses, successful reset notification and token revocation, and login with the email prefilled → AC-10
- [ ] Use keyboard only to complete forms and toggle password visibility. Confirm labels, autocomplete, focus indicators, status announcements, inline 401, 403, and 422 errors, preserved email on retry, and visible `Retry-After` delay for 429 → AC-11

### Value sourcing

- [ ] V-1: Enter name, email, password, and confirmation. Confirm each request value comes from its matching field and no password is persisted → Submit signup
- [ ] V-2: Enter uppercase email with surrounding spaces on signup, login, resend, and recovery forms. Confirm requests use the trimmed lowercase address and the backend uses that value for lookup and storage → Canonicalize an email
- [ ] V-3: Sign up and inspect `/auth/verify-email`. Confirm the address is carried from the form; open the route directly and confirm the resend form asks for an address → Show pending verification
- [ ] V-4: Open a valid signed verification link and confirm the API updates `User.email_verified_at`; do not infer verification from a client supplied value → Mark an account verified
- [ ] V-5: Open the failure redirect and confirm only `verification=failed` signals the generic explanation and resend action, with no email or token → Show verification failure
- [ ] V-6: Sign in successfully and confirm session token and expiry are sourced from `data.token` and `data.expires_at` → Establish a session
- [ ] V-7: Inspect the login request and confirm `device_name` is the fixed value `web` → Label a web token
- [ ] V-8: Make an authorized request with browser storage available and unavailable. Confirm the header uses the stored or in memory `ACCESS_TOKEN` value → Send an authorized request
- [ ] V-9: Confirm the navigation name comes from login `data.user` or `GET /api/user`, not a persisted profile → Show the signed in name
- [ ] V-10: Restore from `ACCESS_TOKEN` and vary `/api/user` between success, 401, and network failure. Confirm the user or guest state follows the response → Restore session
- [ ] V-11: Start login from different internal paths, queries, and hashes, then use no prior path and an unsafe external path. Confirm the destination comes only from internal router state or defaults to `/` → Return after login
- [ ] V-12: Open `/auth/reset-password` with email and token query values. Confirm the page reads them, removes them from the URL, and keeps the token in memory for submission → Open password reset
- [ ] V-13: When the backend is available, set `WEB_APP_URL` to the approved frontend origin and inspect verification and reset emails. Confirm links use only that fixed origin and the documented auth paths → Build email redirects
- [ ] V-14: Trigger email cooldowns for known and unknown addresses. Confirm response equality and the retry message comes from the API `Retry-After` header → Show a request cooldown
- [ ] V-15: Compare task, journal, timer, and settings stores before and after the auth flows. Confirm this feature neither reads nor writes them → Transfer local data

## Commands

- [ ] `cd web && npm run lint` → lint passes
- [ ] `npm run typecheck:web` → web typecheck passes
- [ ] `cd web && npm run test -- --run --maxWorkers=1 src/features/auth src/app/routes/auth src/config/__tests__/axios.test.ts src/app/__tests__/router.test.ts src/features/ui/navigation/__tests__/page-links.test.tsx src/features/ui/__tests__/navigation/Sidebar/Default/Index.test.tsx src/features/ui/__tests__/navigation/Sidebar/Settings/components/SettingsMobileNavigation.test.tsx src/features/ui/__tests__/navigation/Sidebar/Settings/components/MobileLink.test.tsx` → focused auth and navigation tests pass
- [ ] `git diff --check` → no whitespace errors

## Acceptance-criteria coverage

- AC-1 covered by UI step 1 and V-15
- AC-2 covered by UI step 2
- AC-3 covered by UI step 3 and V-1 to V-2
- AC-4 covered by UI step 4 and V-3
- AC-5 covered by UI step 5 and V-4 to V-5
- AC-6 covered by UI step 6 and V-6 to V-7
- AC-7 covered by UI step 7 and V-8 to V-10
- AC-8 covered by UI step 8 and V-11
- AC-9 covered by UI step 9
- AC-10 covered by UI step 10 and V-12 to V-13
- AC-11 covered by UI step 11 and V-14