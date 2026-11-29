# 0016. Web authentication client

**Date**: 2026-11-29
**Status**: In Progress

## Summary

Add optional signup, email verification, login, logout, and password recovery to the web app. Use the existing Laravel API and Sanctum bearer tokens, while keeping every app page available to guests. This gives users an account foundation for later sync, but does not transfer any local browser data.

## Context

> ⚠️ Premise note: This feature enables accounts, but it does not deliver the cross device data transfer you identified as the main goal. That belongs to the separate Account Data Sync feature. The shared identity decision and backend Auth API also remain separate work, so this spec defines only the web client contract and depends on those decisions.

The web app is a React 19 and Vite application. Its router already has placeholder routes at `/auth/login` and `/auth/signup`, and its Axios client sends a bearer token from `localStorage`. The current `Auth` layout is a placeholder; `docs/design.md` describes the centered auth layout and shared form controls to build. The backend currently exposes only `/api/health`; it has an existing `User` model, Sanctum token support, a common API response envelope, and no login or registration endpoints. The API foundation defers cookie auth until the web and API have a shared domain or verified same origin proxy.

The web scope is in progress and asks for optional login and signup. The user confirmed that all app routes must remain public during the alpha. They also chose email verification, password recovery, a persistent web session, and a separate backend API feature. Account data sync, shared web and mobile identity design, account management, and the later UI overhaul remain outside this web feature.

## Requirements

**User stories**:

* As a guest, I want to keep using the app without an account so that signup does not block alpha testing.
* As a user who wants an account, I want to verify my email and sign in so that I can establish an identity for future sync.
* As a signed in user, I want my session to survive reloads and be able to sign out so that I control account access on this browser.
* As a user who forgets a password, I want to recover access through my verified email.

**Acceptance criteria**:

* **AC-1**: Existing app routes remain usable without authentication. Login state never gates a route, changes existing local data, or transfers local data to the server.
* **AC-2**: Guests see the existing Login navigation action, can reach signup from the login form, and can return home from each auth screen. Build `/auth/login`, `/auth/signup`, `/auth/verify-email`, `/auth/forgot-password`, and `/auth/reset-password` using the centered auth layout described in `docs/design.md` and the shared UI primitives.
* **AC-3**: Signup collects required name, email, password, and password confirmation. The API trims and lowercases email before uniqueness checks and storage. Passwords must be 12 to 128 characters, match confirmation, and have no extra character composition rules. Field validation errors appear beside their inputs.
* **AC-4**: A successful signup creates an unverified account, sends a verification email, issues no access token, and opens a dedicated check your email page with a resend action. Signup responses do not reveal whether an email is already registered. Retried signup for an existing unverified account resends when the one minute email cooldown allows. Unverified accounts are removed after 30 days.
* **AC-5**: A signed verification link is valid for 24 hours. A valid link marks the email verified and redirects to login with the email prefilled and a success message. It does not sign the user in. Reopening a valid link for an already verified account is treated as success. An invalid or expired link returns to login with an explanation and a resend action.
* **AC-6**: Login accepts a normalized email, password, and the fixed device label `web`. Only verified users receive a Sanctum token. Success returns the token, its fixed 30 day expiry, and user `id`, `name`, `email`, and `email_verified_at`. Invalid credentials use a generic inline error. Correct credentials for an unverified account show the verification resend action.
* **AC-7**: The client saves only the bearer token in `localStorage` under the existing `ACCESS_TOKEN` key, with storage access wrapped in error handling. On startup, a stored token is checked with `GET /api/user`; the app remains usable while this check runs. An invalid token is removed. A network failure keeps the token but shows the guest navigation until the client retries on the browser `online` event. If browser storage is unavailable, the client keeps the token in memory for the current tab and warns that it will not survive reload.
* **AC-8**: A successful login returns the user to the page that opened login, or `/` when there is no prior page. A valid signed in user who opens login or signup is returned to the current public page, or `/`. The navigation then shows the user display name and a Sign out action.
* **AC-9**: Sign out revokes only the current browser token, clears local auth state immediately, and updates other tabs through the browser storage event. If the logout request fails, the user is still signed out locally and sees a warning. Signing out does not redirect or restrict the current app page.
* **AC-10**: A user can request password recovery and set a new password from the email link. Only verified accounts receive reset links, but the response is generic for unknown or unverified emails. Reset links expire after 60 minutes. A successful reset sends a security notification, revokes all of the user's tokens, and returns to login with the email prefilled.
* **AC-11**: Auth forms have visible labels, correct email and password autocomplete values, inline field errors, accessible status messages, a keyboard accessible password visibility control, and a loading state during requests. Email request failures preserve the address and offer retry. Auth form `401`, `403`, and `422` responses bypass global toast handling and are shown in the form. A login `401` does not clear an existing token. A `429` shows the API retry delay when present.

## Options considered

### Option 1: Web client on the existing Laravel API

Build the web flows against the existing API envelope and Sanctum bearer token approach. The backend Auth API owns user creation, verification email, password recovery, token issuance, and revocation.

**Pros**:

* Reuses the backend and bearer token contract already chosen for the web API.
* Stays on the API path intended to serve web and mobile, while leaving their shared identity model to its own feature.
* Adds no external identity vendor to a free alpha.

**Cons**:

* The web flows cannot work end to end until the separate backend Auth API and real email delivery are available.
* A browser bearer token in `localStorage` can be read by injected JavaScript.

### Option 2: Hosted identity provider

Use a hosted provider to own web signup, verification, login, and password recovery, then connect its identity to the Laravel API.

**Pros**:

* Provides a mature set of account flows without building each one in Laravel.
* May reduce the amount of email and password lifecycle code the project owns.

**Cons**:

* Adds a provider, its configuration, and a second identity integration to a project that already has Laravel and Sanctum.
* Makes the planned shared account identity and later data sync depend on provider mapping and pricing.

### Option 3: Defer web auth until sync is designed

Leave the routes as placeholders until the shared identity model and account data sync are decided.

**Pros**:

* Avoids committing to a client contract before the shared identity feature is designed.
* Cannot be mistaken for delivering cross device data sync.

**Cons**:

* Leaves the in progress web auth feature unusable and delays testing the optional account flow.
* Does not remove the need for the web client when the backend Auth API is built.

## Decision

**Chosen option**: Option 1: Web client on the existing Laravel API

Build optional web auth flows against a typed client contract for the separate Laravel Auth API. Keep the existing app public, use the existing Sanctum bearer token approach, and leave cross device data transfer to the Account Data Sync feature.

**Implementation skills**: `vercel-react-best-practices` (`vercel-labs/agent-skills`, `.agents/skills/vercel-react-best-practices/`) · `vercel-composition-patterns` (`vercel-labs/agent-skills`, `.agents/skills/vercel-composition-patterns/`) · `web-design-guidelines` (`vercel-labs/agent-skills`, `.agents/skills/web-design-guidelines/`) · `laravel-sanctum-api-auth` (`neuraliq/laravel-sanctum-api-auth`, `.agents/skills/laravel-sanctum-api-auth/`)

## Rationale

The web app already sends bearer tokens, the backend already has Sanctum, and the project has a shared response envelope. The API foundation defers cookie auth until a shared domain or verified same origin proxy exists, so bearer tokens are the usable path for this alpha. A small `AuthProvider` should own token access and session state while the nav and forms consume one context contract. The user record stays in memory; the only persisted auth value is the token. The shared identity still needs its own decision. Because the API and email sender do not exist yet, the web feature defines their required contract without taking ownership of their implementation.

The app is in alpha and the user explicitly chose public routes and optional accounts. The selected scope creates an account foundation without pretending that account creation moves existing tasks, journal entries, settings, or other local data. The hosted provider option would add a service before the current Laravel API has had a chance to serve the requirement.

## Feature design

**Data model sketch**:

| Entity | Fields and constraints | Relationship |
| --- | --- | --- |
| `User` (existing backend record) | `id` bigint primary key; required `name` string up to 255 characters; required unique `email` string up to 255 characters; nullable `email_verified_at`; required hashed `password`; timestamps. Email is trimmed and lowercased before lookup and storage. | One user has many access tokens. The shared identity feature must confirm this representation before cross platform sync. |
| `PersonalAccessToken` (existing Sanctum record) | `id`; polymorphic `tokenable_type` and `tokenable_id`; required token `name`; unique token hash; nullable abilities and `last_used_at`; indexed nullable `expires_at`; timestamps. Each login creates a separate token named `web`, expiring 30 days after creation. | Many tokens belong to one user. Logout removes only the current token. Password reset removes all of that user's tokens. |
| `password_reset_tokens` (existing backend record) | Normalized `email` primary key, hashed token, nullable `created_at`. One current reset record per email, with a 60 minute lifetime. | Keyed by email rather than a user foreign key. |
| Browser auth state | `AuthProvider` exposes session status, current user, and auth actions through one context. It owns the bearer token in `ACCESS_TOKEN` and falls back to memory for this tab when storage is unavailable. Load the user from the API. | No database entity or persisted user profile. Auth screens and navigation do not read browser storage directly. Existing task and settings stores are untouched. |

No schema or migration is added by this web feature. The generated Sanctum token migration already exists but remains a backend Auth API responsibility to apply deliberately.

**State transitions**:

| State or event | Result |
| --- | --- |
| Guest submits valid signup | API creates an unverified user, sends or queues verification email, and the client shows the verification status page. No token is issued. |
| User opens a valid verification link | API sets `email_verified_at` and redirects to login with the email prefilled. Repeated valid links remain successful. |
| Verified guest submits valid login | API returns a new token and user identity. Client stores the token and shows the display name menu. |
| App starts with a stored token | Client calls `GET /api/user`. A valid response establishes signed in state; HTTP 401 removes the token; network failure keeps the token but leaves guest navigation visible until retry on the browser `online` event. |
| User signs out | Client removes the current token and updates same origin tabs immediately. API revokes only that token. |
| User resets password | API changes the password, sends a notification, and revokes every token for that user. Other devices discover revocation on their next API request. |

**API surface**:

These are the web client's expected contract for the separate backend Auth API. JSON responses use the existing `success`, `data`, and `message` envelope. The verification link is a browser redirect, not a JSON response.

| Web route | Purpose and state |
| --- | --- |
| `/auth/login` | Email and password form, verification and reset success messages, and links to signup and recovery. |
| `/auth/signup` | Name, email, password, and confirmation form. Successful signup navigates to the pending verification route. |
| `/auth/verify-email` | Check your email state and resend form. Carry the address from signup in route state or an email query value; allow address entry when opened directly. |
| `/auth/forgot-password` | Request a reset link with a neutral response. |
| `/auth/reset-password?email=…&token=…` | Set a new password from the email link. Keep the token in memory after parsing and remove auth query values from the address bar. |

| Endpoint | Method | Key inputs | Key outputs | Auth | Key errors |
| --- | --- | --- | --- | --- | --- |
| `/api/register` | `POST` | `name`, normalized `email`, `password`, `password_confirmation` | HTTP `202`; generic accepted message with `data: null`; no token | Public | `422` invalid fields; `429` IP limit |
| `/api/login` | `POST` | normalized `email`, `password`, fixed `device_name: "web"` | HTTP `200`; `token`, `expires_at`, `user` with `id`, `name`, `email`, `email_verified_at` | Public | `401` generic invalid credentials; `403` correct credentials but email unverified; `422`; `429` |
| `/api/user` | `GET` | Bearer token | HTTP `200`; current user's `id`, `name`, `email`, `email_verified_at` | Bearer with `account:read` ability | `401` missing, expired, or revoked token |
| `/api/logout` | `POST` | Current bearer token | HTTP `200`; success message; no user data | Bearer with `account:logout` ability | `401` invalid token |
| `/api/email/verification-notification` | `POST` | normalized `email` | HTTP `200`; same generic message for unknown, verified, or unverified addresses | Public | `429` one minute email limit; `5xx` delivery request failure |
| `/email/verify/{id}/{hash}` | `GET` | Signed link with 24 hour expiry | HTTP `302` to the fixed web origin at `/auth/login?verified=1&email=…` on success | Public signed link | Invalid or expired links redirect to login with resend guidance |
| `/api/forgot-password` | `POST` | normalized `email` | HTTP `200`; same generic message for unknown, unverified, or verified addresses. For verified users, email a link to `/auth/reset-password?email=…&token=…`. | Public | `429` one minute email limit; `5xx` delivery request failure |
| `/api/reset-password` | `POST` | `email`, reset `token`, `password`, `password_confirmation` | HTTP `200`; success message; no login token | Public reset token | `422` invalid or expired token or invalid fields; `429` |

The web client uses the existing unversioned `/api` prefix. The backend owns endpoint implementation, email content, signed link generation, the trusted redirect origin, and the API response envelope.

**Value sourcing**:

| Action | Value produced or displayed | Source |
| --- | --- | --- |
| Submit signup | Name, email, password, and confirmation | User input; name and email map to the existing `User` fields. Password is never persisted by the web client. |
| Canonicalize an email | Trimmed lowercase address | Signup, login, resend, and recovery input, normalized by the backend before lookup or storage. |
| Show pending verification | Address and resend target | Email form input carried in route state or an email query value at `/auth/verify-email`. If no address is present on a direct visit, ask for it in the resend form. |
| Mark an account verified | Verification status | Signed link result updates `User.email_verified_at`. |
| Establish a session | Token and expiry | `data.token` and `data.expires_at` from successful `/api/login`; the API creates a fixed expiry 30 days after issuance. |
| Label a web token | Token device name | Fixed client value `web`, sent as `device_name` to `/api/login`; no browser fingerprint is collected. |
| Send an authorized request | Bearer token | `ACCESS_TOKEN` when browser storage is available, or the in memory session token when storage access fails. |
| Show the signed in name | Display name and account identity | `data.user` from login or the current user's `GET /api/user` response. No profile is cached in `localStorage`. |
| Restore session | Valid user or guest state | Existing `ACCESS_TOKEN` value plus the result of `GET /api/user`. HTTP 401 clears the token; network errors preserve it. |
| Return after login | Destination route | React Router location state supplied by the Login navigation action; use `/` when no prior route exists. Accept only an internal app path. |
| Open password reset | Email and reset token | Email link created by the backend Auth API, passed to `/auth/reset-password`, then held in memory after query values are removed. |
| Build email redirects | Frontend origin and auth path | Fixed backend `WEB_APP_URL` configuration and the selected `/auth/login` or `/auth/reset-password` path. Never accept an arbitrary redirect URL from a request. |
| Show a request cooldown | Retry time | HTTP `Retry-After` header from the API. Email actions are limited once per minute per normalized email. |
| Transfer local data | No value in this feature | Future Account Data Sync spec. This feature does not read or write existing task, journal, timer, or settings stores. |

**Key invariants**:

* No account is signed in until its email is verified and the user submits credentials.
* Public app routes remain available to guests, during session restoration, and after logout.
* Signup, resend, and password recovery responses do not confirm whether an email exists. Apply email cooldowns before account lookup and return the same `429` response for known and unknown addresses.
* Signup is limited to 3 requests per minute per IP. Failed login is limited to 5 attempts per minute by normalized email and IP. Verification and reset email requests are limited to one per minute per normalized email. Apply the cooldown before looking up account state. Return HTTP 429 with `Retry-After`.
* Verification links expire after 24 hours. Password reset links expire after 60 minutes. Unverified accounts are deleted after 30 days.
* Password reset is only available to verified accounts, sends a security notification on success, and revokes all account tokens. Logout revokes only the current token.
* Keep auth state behind `AuthProvider`; forms and navigation consume its context rather than reading browser storage or calling the API directly. Store only the bearer token in browser storage. Never store passwords, reset tokens, or the full user profile. Handle storage access errors without blocking the public app.
* Use the API's narrow `account:read` and `account:logout` token abilities for the current endpoints. The future sync feature must define and add its own abilities before accessing synced data.
* Do not add a username, OAuth, account settings page, self service account deletion, route guards, or local data migration in this feature.

**Security model**:

Signup, login, email resend, password reset, and signed verification links are public operations with the rate limits and generic responses above. `GET /api/user` and `POST /api/logout` require the current user's bearer token. No role or admin permissions are introduced. This feature does not expose task or other user data. Because these operations change account access, the backend Auth API must emit audit events for registration, verification, login outcomes, logout, password reset, and token revocation, without recording passwords, bearer tokens, reset tokens, or raw auth query values.

The account contains a display name and email, treated as personal data with no named regulatory program in scope. Production auth calls use HTTPS. Passwords remain in password inputs only and are sent over the API connection. Access tokens are readable by JavaScript in `localStorage`, an accepted alpha tradeoff from the existing API foundation. Avoid logging tokens, passwords, reset links, or auth query values. Remove auth query values from the browser URL after reading them and do not send them to analytics. Use a fixed configured web origin for email redirects.

**Configuration required**:

* No new web secret. Continue using the existing `VITE_BASE_API_URL` and backend `CORS_ALLOWED_ORIGINS` configuration.
* Backend Auth API must set `WEB_APP_URL` to the exact web origin used for verification and reset links. The backend must also replace the current `MAIL_MAILER=log` setting with a real email transport and configure its credentials and queue worker. Those provider choices belong to the separate backend Auth API feature.

**Critical test scenarios**:

* Happy path: visit the public app as a guest, create an account, see the pending verification page, verify by email, sign in, reload, and confirm the display name and current page return correctly. Verifies **AC-1** through **AC-8**.
* Signup privacy: submit an existing email and a new email, confirm the client receives the same generic response and cooldown status; retry an unverified signup inside and outside the cooldown. Verifies **AC-3**, **AC-4**, and **AC-11**.
* Verification failure: use expired, invalid, and already verified links; confirm the selected redirect and resend behavior, with no token issued from the email link. Verifies **AC-4** and **AC-5**.
* Session failure: distinguish invalid login `401`, expired `/api/user` `401`, and temporary network failure. Confirm only the expired session clears the token, the app remains public, and no invalid login triggers the global session expired toast. Verifies **AC-6** and **AC-7**.
* Storage and tabs: block `localStorage`, sign in using the memory fallback, remove the token in one tab, and confirm other tabs update. Verifies **AC-7** and **AC-9**.
* Password recovery: request reset for unknown and verified emails, use expired and valid reset tokens, then confirm success notification, token revocation, and login destination. Verifies **AC-10** and **AC-11**.
* Authorization: call `/api/user` and `/api/logout` without a valid bearer token and confirm the API rejects them, while all web app routes still render for guests. Verifies **AC-1**, **AC-7**, and **AC-9**.

## Build plan

Follow the Skateboard approach by first establishing the smallest complete client session contract, then shipping the signup and sign in path before adding recovery and its less common failure states. Backend endpoint implementation and email provider setup remain in their separate feature.

1. Add typed auth API methods and an `AuthProvider` context boundary using the existing Axios client and API envelope. Preserve `ACCESS_TOKEN`, handle storage failure, validate sessions with `GET /api/user`, and make auth `401`, `403`, and `422` responses distinct from expired session errors. Satisfies **AC-6**, **AC-7**, and **AC-11**.
2. Build login, signup, and verification status routes using the current `AuthLayout` and shared UI primitives. Add input validation, verification resend, signed link return states, and navigation from guest Login to signup. Satisfies **AC-2** through **AC-6** and **AC-11**.
3. Connect successful login to the signed in navigation menu, internal return destination, session restoration, current token logout, and same origin tab updates. Keep all existing app routes public. Satisfies **AC-1**, **AC-7**, **AC-8**, and **AC-9**.
4. Add forgot password and reset password routes, generic email request states, expiring token handling, retry feedback, and the login destination after reset. Satisfies **AC-10** and **AC-11**.
5. Add focused Vitest coverage for forms, API services, auth state transitions, session failures, storage restrictions, accessible errors, and public route behavior. Verify the API contract with the separate backend Auth API when it is available. Satisfies **AC-1** through **AC-11**.

## Consequences

**Positive**:

* Users can opt into an account without giving up access to the existing local app.
* The web client uses the project's existing API and token conventions rather than adding an identity provider.
* Verification, session expiry, logout, and password recovery have explicit client behavior for the separate API to implement.

**Negative / tradeoffs**:

* Email flows cannot work end to end until the backend Auth API and a real email transport are ready.
* A stolen token can be used until logout, password reset, or its 30 day expiry. Browser JavaScript can read tokens stored in `localStorage`.
* Users cannot manage devices, delete accounts, or sync local data in this feature. Other devices learn that a token was revoked only on their next API request.

**Neutral**:

* No web database migration or change to existing local stores is needed.
* The current auth layout and visual system are used until the planned broader UI review.

## Follow-up

* [ ] Design and build the separate backend Auth API against this client contract. Choose a real email provider, set `WEB_APP_URL`, configure delivery and queue processing, define audit event retention, apply the Sanctum token migration deliberately, prune expired tokens, and delete unverified accounts after 30 days.
* [ ] Design the repository wide User Accounts feature before extending this identity to mobile. This web client currently relies on the existing `id`, `name`, `email`, and `email_verified_at` fields.
* [ ] Design Account Data Sync separately to move the existing local browser data across devices. This auth feature does not migrate or synchronize it.
* [ ] Design an account page and self service deletion before public launch. Decide usernames and OAuth only with their corresponding later profile and identity features.