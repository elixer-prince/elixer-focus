# 0005. Shared user accounts

**Date**: 2026-12-05
**Status**: Accepted

## Summary

One account works on web and mobile. The backend already issues Sanctum bearer tokens (secret strings sent with API requests) for both device labels, and this spec fixes that shipped contract as the shared identity and session model so mobile sign in and account data sync build on it without re deciding auth. No new endpoints, fields, or token mechanics are added. Mobile keeps its token in Expo SecureStore (the iOS Keychain and Android Keystore) and email links finish on the web.

## Requirements

**User stories**:

* As a mobile user, I want to sign in with the same account I use on web so that my identity is consistent across devices.
* As a maintainer, I want one documented session contract so that mobile auth and data sync do not fork the auth design.
* As a user, I want sign out and password reset to behave predictably on every device.

**Acceptance criteria**:

* **AC-1**: The shared account identity is exactly `User.id` (bigint primary key), `name` (string up to 255 characters), `email` (trimmed, lowercased, unique, up to 255 characters), and `email_verified_at` (nullable timestamp). No additional identity fields are introduced by this feature.
* **AC-2**: Both platforms authenticate through the existing endpoint set only: `POST /api/register`, `POST /api/login`, `GET /api/user`, `POST /api/logout`, `POST /api/email/verification-notification`, the signed `GET /email/verify/{id}/{hash}` link, `POST /api/forgot-password`, and `POST /api/reset-password`. No new endpoints are added.
* **AC-3**: Each successful login creates one Sanctum personal access token named for the `device_name` value (`web` or `mobile`), with abilities `account:read` and `account:logout` and an expiry exactly 30 days (720 hours) after issuance. `expires_at` is a UTC timestamp. There is no refresh token mechanism; an expired or revoked token requires signing in again.
* **AC-4**: Token abilities are identical on both platforms. Platform or capability scoped abilities are deferred to the account data sync spec.
* **AC-5**: `POST /api/logout` revokes only the token used for the request. A completed password reset revokes every token for the account on every platform. Unverified accounts are deleted 30 days after creation along with their tokens and reset records.
* **AC-6**: Token storage is fixed per platform: web keeps the bearer token in `localStorage` under `ACCESS_TOKEN` per web spec 0016; mobile stores it in Expo SecureStore under the same `ACCESS_TOKEN` key, falling back to an in memory token for the current app session with a warning when SecureStore is unavailable. Email verification and password reset links always finish on the fixed `WEB_APP_URL` web origin, including for accounts created on mobile; on mobile the link opens in the system browser and never completes inside a native flow.
* **AC-7**: Auth never gates app usage. Guests keep full access to every screen on both platforms with UI identical to signed in users except for auth navigation (sign in and sign up versus sign out), and this feature never reads, writes, or transfers local task, journal, timer, or settings data. A null `email_verified_at` means unverified; how that displays is a platform UI detail and never gates access.
* **AC-8**: Audit events continue to record `client_label` as `web` or `mobile`: from `device_name` on login and from the current token's `name` on authenticated actions. No new audit event types or identity fields are introduced.
* **AC-9**: All request validation, rate limits, generic responses (including the identical `202` signup response for a known email on either platform), error envelopes, and ability enforcement (`403` for a token missing a required ability) are inherited unchanged from backend spec 0002. An invalid `device_name` returns `422` with a field error. On logout or reset request failure, each client still clears local session state and shows a warning.

## Decision

**Chosen option**: Option 1: Ratify the shipped Sanctum contract

The backend Auth API as built is the shared identity and session contract for web and mobile. Identity fields, endpoints, token naming, abilities, expiry, revocation rules, email link destinations, and per platform token storage are fixed as described in the feature design below.

**Implementation skills**: `laravel-sanctum-api-auth` (`neuraliq/laravel-sanctum-api-auth`, `.agents/skills/laravel-sanctum-api-auth/`) · `vercel-react-native-skills` (`boostbrothers/agent-skills-fe`, `.agents/skills/vercel-react-native-skills/`)

## Feature design

**Data model sketch**:

| Entity | Fields and constraints | Relationship |
| --- | --- | --- |
| `User` (existing) | `id` bigint primary key; required `name` string up to 255; required unique normalized `email` string up to 255; nullable `email_verified_at` timestamp; required hashed `password`; timestamps. No new fields. | One user has many Sanctum tokens and audit events. |
| `PersonalAccessToken` (existing Sanctum table) | `id`; polymorphic `tokenable_type` and `tokenable_id`; required token `name` limited to `web` or `mobile`; unique token hash; nullable abilities, `last_used_at`, indexed `expires_at`; timestamps. Abilities are exactly `account:read` and `account:logout`; expiry is 30 days after issuance. | Many tokens belong to one user; each login creates a separate token. |

No schema changes, migrations, or new tables are introduced by this feature.

**State transitions**:

| State or event | Result |
| --- | --- |
| Signup on either platform | Unverified user created, verification email queued, no token issued. |
| Valid verification link | `email_verified_at` set, redirect to the fixed web login route. No token issued. |
| Verified login on web or mobile | One 30 day token named for the `device_name`, abilities `account:read` and `account:logout`. |
| Token reaches `expires_at` or is revoked | API rejects it with `401`; the client treats the user as signed out and requires a new login. No refresh path exists. |
| Sign out on one device | Only that device's token is deleted; other platform sessions continue. |
| Password reset completed | Password updated, security email queued, every token for the user deleted on all platforms. |
| Unverified account reaches 30 days | User, tokens, and reset record deleted; audit events retained with null user reference until their 90 day expiry. |

**API surface**:

The contract is the existing Auth API surface from backend spec 0002, used identically by both platforms. JSON responses use the `success`, `data`, `message` envelope.

| Endpoint | Method | Key inputs | Key outputs | Auth | Key errors |
| --- | --- | --- | --- | --- | --- |
| `/api/register` | `POST` | `name`, `email`, `password`, `password_confirmation` | `202` generic accepted response, no token | Public | `422`, `429`, `503` |
| `/api/login` | `POST` | `email`, `password`, `device_name` (`web` or `mobile`) | `200` with `token`, `expires_at`, user `id`, `name`, `email`, `email_verified_at` | Public | `401` generic, `403` unverified, `422`, `429`, `503` |
| `/api/user` | `GET` | Bearer token | `200` with current user identity | Bearer, `account:read` | `401`, `403`, `503` |
| `/api/logout` | `POST` | Current bearer token | `200` success message | Bearer, `account:logout` | `401`, `403`, `503` |
| `/api/email/verification-notification` | `POST` | `email` | `200` generic message | Public | `422`, `429`, `503` |
| `/email/verify/{id}/{hash}` | `GET` | Signed link, 24 hour expiry | `302` to fixed web login route | Public signed link | Generic failure redirect |
| `/api/forgot-password` | `POST` | `email` | `200` generic message | Public | `422`, `429`, `503` |
| `/api/reset-password` | `POST` | `email`, `token`, `password`, `password_confirmation` | `200` success, no token | Public reset token | `422`, `429`, `503` |

**Value sourcing**:

| Action | Value produced or displayed | Source |
| --- | --- | --- |
| Sign in on a platform | Device label for the token and audit events | `device_name` request field, fixed client value `web` or `mobile`; never inferred from headers or user agent. |
| Sign in | Bearer token and expiry | Sanctum plain text token returned once by `/api/login`; hash stored in `PersonalAccessToken.token`; `expires_at` is issuance time plus 30 days. |
| Show signed in identity | Display name and account id | `data.user` from login or `GET /api/user`, sourced from `User.id`, `name`, `email`, `email_verified_at`. |
| Restore a session | Valid user or signed out state | Stored token (`ACCESS_TOKEN` in web `localStorage`, `ACCESS_TOKEN` in mobile SecureStore, or the in memory fallback) plus the `GET /api/user` result; `401` clears the session, network failure preserves the token per each client's existing rules. |
| Complete email verification or password reset | Link destination | Fixed `WEB_APP_URL` configuration plus the auth path; never a request supplied redirect. On mobile the system browser opens the web origin. |
| Sign out | Revoked token | The bearer token on the request; only its `PersonalAccessToken` row is deleted. |
| Password reset | Revocation scope | All `PersonalAccessToken` rows for the `User.id` being reset, across both platforms. |
| Record an audit event | Client label | `device_name` on login; the current token's `name` on authenticated actions such as `GET /api/user` and `POST /api/logout`; server clock for timestamps. |

**Key invariants**:

* One account identity serves both platforms; no platform specific profile fields exist.
* Every token carries exactly `account:read` and `account:logout`; no wildcard abilities and no platform scoped abilities until the sync spec defines them.
* `device_name` accepts only `web` or `mobile`; token name, audit `client_label`, and storage location all derive from it.
* Logout is per device; password reset and unverified cleanup are account wide.
* Email actions always resolve on the fixed web origin; mobile never receives auth links in a native flow.
* Guests retain full app access on both platforms; auth state never gates routes or local data, and the only UI difference is auth navigation.
* Token storage differs by platform (web `localStorage`, mobile SecureStore with an in memory fallback) but the token value, key name, and API usage are identical.

**Security model**:

Signup, login, verification, and recovery are public operations governed by the rate limits, generic responses, and audit rules in backend spec 0002. `GET /api/user` and `POST /api/logout` require a valid token with the matching ability and act only on that token's user. No roles, administrators, or cross account access are introduced. The account holds a display name and email treated as personal data with no named regulatory program in scope; production traffic uses HTTPS. Mobile tokens live in SecureStore rather than plain storage, which is stricter than the accepted web `localStorage` tradeoff. Audit events retain the existing retention and content rules.

**Critical test scenarios**:

* Happy path: a verified user signs in on web and on mobile with the same account, each receiving an independent 30 day token named for its platform. Verifies **AC-2**, **AC-3**.
* Expiry: a token past `expires_at` receives `401` from `GET /api/user` on either platform, and the client returns to a signed out state without affecting the other platform's session. Verifies **AC-3**, **AC-7**.
* Revocation split: signing out on mobile deletes only the mobile token while the web token still works; a completed password reset deletes tokens on both platforms. Verifies **AC-5**.
* Contract stability: `device_name` values outside `web` and `mobile` return `422` with a field error, tokens carry only the two defined abilities, and a token missing a required ability gets `403`. Verifies **AC-3**, **AC-4**, **AC-9**.
* Storage fallback: with SecureStore unavailable, mobile keeps the token in memory for the session with a warning and signs out cleanly on `401`. Verifies **AC-6**, **AC-7**.
* Guest access: with no token, every app screen remains usable on both platforms. Verifies **AC-7**.

## Build plan

Build approach: Skateboard (project default). The thinnest usable whole here is the confirmed contract itself, so the work is verification and recording rather than new construction.

1. Review `backend/app/Http/Controllers/Api/AuthController.php` and `backend/tests/Feature/AuthApiTest.php` against this contract: `device_name` accepts only `web` and `mobile` with a `422` field error otherwise, mobile logins issue tokens with `account:read` and `account:logout` and a UTC `expires_at` 30 days out, logout revokes only the current token, password reset revokes all user tokens, and hosted `WEB_APP_URL` matches the web origin. Add test assertions only where a gap is found. Satisfies **AC-2**, **AC-3**, **AC-4**, **AC-5**, **AC-9**.
2. Confirm no schema or endpoint changes are required and record the contract in this spec. Satisfies **AC-1**, **AC-6**, **AC-7**, **AC-8**.
3. Link this spec from the shared user accounts row in `docs/scope/_root/scope.md` when the scope row is updated. Satisfies the feature's done condition.

## Consequences

**Positive**:

* Mobile auth and account data sync inherit a fixed, tested contract instead of re designing auth.
* Any future platform (for example a second mobile build) joins by sending its own `device_name` only if the contract is deliberately extended.

**Negative / tradeoffs**:

* 30 day tokens mean users re authenticate monthly on each device, and there is no way to list or revoke a single forgotten device until account management is built.
* The web `localStorage` token remains readable by JavaScript, an accepted alpha tradeoff already recorded in web spec 0016; mobile SecureStore does not change that web exposure.
* Email verification and reset always finish on the web, so a mobile only user needs a web reachable inbox flow and a browser on the device.
* Mobile carrier grade NAT can put many users behind one IP, so the per IP rate limits in backend spec 0002 may bind sooner on mobile; the per email cooldowns remain the reliable guard.

**Neutral**:

* This feature ships no new code if the existing test coverage already proves the contract; its deliverable is the documented decision plus any small test gaps closed.
* Audit events keep the two value `client_label` vocabulary; finer device detail would require a deliberate contract change later.

## Follow-up

- [ ] The account data sync spec must define and add its own token abilities before any synced data endpoint is built; it must not reuse `account:read` for data access.
- [ ] The planned account management slice may add session listing and per device revocation; that is out of scope here.
- [ ] The mobile auth feature (Expo app foundation work) implements the SecureStore token storage and `device_name: "mobile"` login when it is built.
