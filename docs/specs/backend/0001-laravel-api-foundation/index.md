# 0001. Laravel API foundation

**Date**: 2026-11-28
**Status**: Accepted

## Summary

Upgrade the backend to Laravel 13 and add the smallest usable API foundation. Use bearer tokens for the current alpha, since the web client already sends them and the API has no shared custom domain with the web app. Keep browser cookie authentication as a later option, and do not apply the generated token table migration as part of this foundation.

## Requirements

**User stories**:

- As a web and mobile developer, I want a working API foundation so that the planned clients can use one backend.
- As a maintainer, I want health and cross origin behavior to be predictable so that I can verify the API and connect the alpha web app safely.

**Acceptance criteria**:

- **AC-1**: The backend runs on Laravel 13, declares PHP 8.3 or later, and has Composer dependencies compatible with that runtime.
- **AC-2**: API routes load under `/api`, and the public `GET /api/health` endpoint returns HTTP 200 with the approved response envelope and `data.status` set to `ok`. The health check does not require a database connection.
- **AC-3**: Browser access uses an explicit origin allowlist from `CORS_ALLOWED_ORIGINS`. The local origin `http://localhost:5173` and the exact hosted alpha origin can make API requests using `GET`, `POST`, `PUT`, `PATCH`, `DELETE`, and `OPTIONS` methods with `Accept`, `Authorization`, `Content-Type`, and `X-Requested-With` headers. Unlisted origins receive no allow origin header. Wildcard origins and credentialed cookies are not enabled.
- **AC-4**: Sanctum is installed through `php artisan install:api` for bearer token authentication. This foundation does not add login or registration endpoints or enable stateful cookie authentication.
- **AC-5**: The installer generated Sanctum token migration remains in the project, but it is not applied to a persistent local or hosted database as part of this foundation. Existing user, email verification, and password reset fields remain unchanged.

## Decision

**Chosen option**: Option 1: Bearer tokens for the alpha.

Use Sanctum bearer tokens for web and mobile clients now. Defer browser cookie authentication until a shared custom domain or a verified same origin proxy is available. (basis: `docs/scope/backend/scope.md`, `web/src/config/axios.ts`, and the installed Sanctum authentication skill)

**Implementation skills**: `laravel-best-practices` (`laravel/boost`, `.agents/skills/laravel-best-practices/`) · `laravel-sanctum-api-auth` (`neuraliq/laravel-sanctum-api-auth`, `.agents/skills/laravel-sanctum-api-auth/`)

## Feature design

**Data model sketch**:

This foundation adds no product data. The existing `users` migration already has unique email, email verification, and password fields, and includes `password_reset_tokens`. `install:api` adds Sanctum's `personal_access_tokens` migration. Do not apply it to a persistent database during this feature; an isolated test database may run migrations for test coverage. Any later normal migration command will apply pending migrations.

**API surface**:

| Endpoint | Method | Key inputs | Key outputs | Auth | Key errors |
|---|---|---|---|---|---|
| `/api/health` | GET | None | HTTP 200, `success: true`, `message: "API is running"`, `data.status: "ok"` | Public | HTTP 500 if the application cannot serve the route |

**Value sourcing**:

| Action | Value produced or displayed | Source |
|---|---|---|
| `GET /api/health` | `success: true` and HTTP 200 | The health route can respond successfully |
| `GET /api/health` | `message: "API is running"` | Existing backend root response and the API response envelope convention |
| `GET /api/health` | `data.status: "ok"` | Fixed health response value; it does not query the database |
| CORS preflight or API response | `Access-Control-Allow-Origin` | Exact match from `CORS_ALLOWED_ORIGINS` |

**Key invariants**:

- Product API paths use the unversioned `/api` prefix. Add a version prefix only when a breaking contract requires it.
- All API responses follow the envelope in [spec 0001](../../_root/0001-api-response-envelope.md).
- The health route is public and reports application liveness only. It does not claim that Neon or another dependency is available.
- CORS lists exact origins, permits `GET`, `POST`, `PUT`, `PATCH`, `DELETE`, and `OPTIONS` methods and `Accept`, `Authorization`, `Content-Type`, and `X-Requested-With` headers, and does not allow credentials.
- Authenticated product routes use Sanctum bearer authentication. Login, token issuance, expiry, revocation, and account authorization are not part of this foundation.
- Do not apply the generated token migration to a persistent database as part of this feature. A later standard migration run will apply pending migrations.
- Keep the existing local and test SQLite configuration. Hosted database connections remain governed by [spec 0003](../../_root/0003-production-database/index.md).

**Security model**:

The health endpoint exposes no user data. Authenticated routes require a valid Sanctum bearer token and must authorize access to the signed in user's records. The Auth API spec defines token lifetime, revocation, and narrow abilities. The web client stores its bearer token in `localStorage`, where injected JavaScript can read it; this remains an accepted alpha tradeoff rather than providing the protection of an `HttpOnly` cookie. Platform secure storage remains a decision for future mobile authentication. Revisit browser cookie authentication after a shared custom domain or verified same origin proxy is available. Never allow all browser origins or expose database credentials to clients.

**Configuration required**:

- `CORS_ALLOWED_ORIGINS`: comma separated exact browser origins. Default local development to `http://localhost:5173` and set the exact current Vercel alpha origin in the hosted API environment. Do not include a wildcard.

**Critical test scenarios**:

- Happy path: request `/api/health` without credentials and receive the approved envelope with HTTP 200, verifying **AC-2**.
- Failure case: send a CORS preflight from an unlisted origin and confirm the response has no `Access-Control-Allow-Origin` header; confirm an allowed origin can request the `Authorization` header, verifying **AC-3**.
- Auth and permission: verify Sanctum rejects a missing or invalid bearer token on a protected test route, while the health route remains public; verify the token migration remains unapplied on persistent databases, verifying **AC-4** and **AC-5**.
- Compatibility: verify the Composer platform requirement and dependency resolution for PHP 8.3 or later, then run the backend test suite, verifying **AC-1**.

## Build plan

Use the Skateboard approach by establishing the compatible Laravel base first, then complete the smallest usable API surface and verify it before later auth endpoints are built.

1. Upgrade the backend framework and Composer constraints to Laravel 13 and PHP 8.3 or later, resolve compatible dependencies, and preserve the existing local SQLite test configuration, satisfies **AC-1**.
2. Run `php artisan install:api`, decline any migration prompt, add the public `/api/health` route using the approved envelope, and do not apply the generated Sanctum token migration to a persistent database, satisfies **AC-2**, **AC-4**, **AC-5**.
3. Configure CORS with `CORS_ALLOWED_ORIGINS`, the exact methods and headers in **AC-3**, and credentials disabled. Use exact local and hosted web origins, satisfies **AC-3**.
4. Add backend feature coverage for the health envelope, CORS allow and deny behavior, Sanctum bearer middleware, migration state, and PHP and Composer compatibility. Run the backend test suite, satisfies **AC-1**, **AC-2**, **AC-3**, **AC-4**, **AC-5**.

## Consequences

**Positive**:

- The API can work with the current Vercel alpha without waiting for a paid domain.
- The separate Auth API builds on the verified route, explicit browser origin controls, and Sanctum bearer support established here.
- The API remains compatible with the existing web client's bearer header and the project's response envelope.

**Negative / tradeoffs**:

- A browser bearer token in `localStorage` is exposed to JavaScript and can be stolen by cross site scripting. Cookie authentication is not enabled for the alpha.
- An incorrect hosted origin setting prevents browser requests until the exact origin is added.
- Token issuance and lifetime belong to the separate Auth API, so this foundation alone does not provide sign in.

**Neutral**:

- `/api/health` confirms that the Laravel route can respond, not that the database is ready.
- The API host remains unselected. The Neon configuration and database recovery constraints remain as recorded in spec 0003.
- Once the Sanctum migration exists, any later normal migration command applies it. Keep the first environment migration for the Auth API slice unless a prior migration run is intentionally approved.

## Follow-up

- [x] Define login and registration behavior, token expiry and revocation, per user authorization, and the web token storage plan in the Auth API and web authentication specs.
- [ ] Choose and implement secure token storage for mobile before mobile authentication is built.
- [ ] After a shared custom domain or verified same origin proxy is available, decide whether to move browser authentication to Sanctum stateful cookies and configure its CSRF and CORS requirements.
- [x] Add the installed `laravel-sanctum-api-auth` skill to the backend agent context through the project context maintenance workflow.
- [ ] Before the first persistent Auth API migration, verify the Sanctum token migration state and meet the recovery gate in backend spec 0002.
- [ ] The Laravel Boost MCP was selected as optional development tooling but is not available in the current Junie tool connections. It is not required by this feature.

## Rationale

Reasoning and options: see [rationale.md](rationale.md).