# Scope: Elixer Focus System (backend)

Laravel 13 API for account access, task sync, and production data services. SQLite remains the local test database, with PostgreSQL for production.

**Build approach:** Skateboard (MVP first; ship the thinnest usable whole, then grow).
**Workflow:** Prototype (just /develop, no separate verify or test steps). Fastest path for infrastructure work. Project default level of rigor.

_These are recommendations to keep your build orderly, not requirements. Skip anything that does not fit: if you already know how to build a feature, use /develop and skip /architect. You decide when a feature is done._

## At a glance

| #   | Feature                    | Phase       | Status  |
| --- | -------------------------- | ----------- | ------- |
| 1   | Laravel API foundation     | Foundation  | done        |
| 4   | Railway feature test environment | Foundation | done |
| 2   | Auth API (tokens)          | Slice 1     | done        |
| 6   | Account deletion API       | Slice 1     | done        |
| 3   | Task sync API              | Slice 2     | done    |
| 5   | Background asset storage   | Slice 2     | in-progress |

## Foundations

### 1. Laravel API foundation · done

Use Laravel 13 for the API foundation, upgrading the existing Laravel 12.35.0 skeleton with the official 13.x upgrade guide. Confirm PHP 8.3 or later and Composer dependency compatibility before building endpoints. The backend is a default skeleton with no API routes in routes/api.php (file does not exist), no API controllers beyond the base Controller.php, and no Sanctum or Passport for token auth. The scope says auth is in progress on the web side, but the backend has nothing to authenticate against yet. This includes creating routes/api.php with the API route prefix, adding Laravel Sanctum for SPA token auth (lighter than Passport, fits the stack), wiring up bootstrap/app.php to load API routes with CORS middleware, adding the users migration password reset and email fields if not present, and creating a health check endpoint (/api/health) for CI verification.

**Done when:** API runs on Laravel 13 with compatible PHP and dependencies, routes load, CORS is configured, Sanctum is installed for token auth, and /api/health returns a response.

**Spec**: [0001](../../specs/backend/0001-laravel-api-foundation/index.md)

- [x] Design it (spec): `/architect laravel api foundation`
- [x] Build it: `/develop laravel api foundation`
  - [x] Upgrade to Laravel 13 and PHP 8.3, then resolve compatible dependencies (AC-1)
  - [x] Add API routes, the health envelope, and Sanctum bearer support while keeping the token migration unapplied to persistent databases (AC-2, AC-4, AC-5)
  - [x] Configure the exact CORS origin allowlist, methods, and headers (AC-3)
  - [x] Add and run backend coverage for health, CORS, Sanctum middleware, migration state, and runtime compatibility (AC-1, AC-2, AC-3, AC-4, AC-5)

code in `backend/`

### 4. Railway feature test environment · done

Use the existing Railway service and its isolated PostgreSQL service to test backend changes without connecting the application to production Neon. Keep authentication disabled until the independent backup and restore gate is met.

**Done when:** the deployed API uses the isolated test database, the database connection is verified, and the alpha Vercel app reaches the API with the expected CORS origin.

- [x] Deploy the API and confirm health and alpha CORS responses
- [x] Confirm the alpha app bundle uses the Railway API and verify the isolated database connection

code in `backend/vite.config.js`. The Railway service and its `railway*.json` files were retired after the Render cutover; production now runs on Render Free per `backend/render-free.md`.

## Slice 1: auth

### 2. Auth API (tokens) · done

Provide the account endpoints used by the web client, including signup, email verification, login, logout, current user, and password recovery. Include working email delivery, token expiry and revocation, and safe account and token cleanup.

**Done when:** the web client completes its account lifecycle against the API, email actions work, and security audit events, token expiry and revocation, and unverified account cleanup follow agreed policies.

**Spec**: [0002](../../specs/backend/0002-auth-api/index.md)

- [x] Design it (spec): `/architect auth api`
- [x] Build it: `/develop auth api`
  - [x] Signup, verification, and session path (AC-1 to AC-4, AC-6, AC-7, AC-10, AC-11)
  - [x] Password recovery and token revocation (AC-2, AC-5 to AC-8, AC-10)
  - [x] Audit events, retention, and cleanup jobs (AC-8 to AC-9)
  - [x] Contract, security, and operational coverage (AC-1 to AC-11)

code in `backend/`

### 6. Account deletion API · done

Let an authenticated account owner permanently delete their account and active server data. Keep the account blocked while deletion retries, and prevent backup recovery from restoring it.

**Done when:** the owner can delete only their own account, cleanup completes and the completion email is queued, and a restored older backup cannot bring the account back.

- [x] Design it (spec): `/architect account deletion: define the deletion contract and safeguards`
- [x] Build it: `/develop implement account deletion endpoint`
  - [x] Add the guarded endpoint, durable intent, and pending account state
  - [x] Complete media and database cleanup, retries, audit, and email
  - [x] Apply deletion records during restore and prune them only when safe

The feature was previously marked done. Its spec and implementation files are absent from the current working tree.

## Slice 2: sync

### 3. Task sync API · done

Persist and sync tasks server-side.

**Done when:** tasks sync between devices.

**Spec**: [0006](../../specs/_root/0006-account-data-sync/index.md)

- [x] Design it (spec): `/architect task sync api`

### 5. Background asset storage · in-progress

Provide private server storage and account scoped APIs for custom background media, including verified asset metadata, cleanup, account purge, and sync integration. The earlier implementation was awaiting production storage setup and the hosted schema migration.

**Done when:** the private bucket and exact CORS origins are configured, the background tables are applied after the hosted Auth API gate, and the deployed API verifies upload, ownership, deletion, and cleanup behavior.

- [ ] Complete production setup: `/develop background asset storage`

The feature was previously in progress. Its spec and implementation files are absent from the current working tree.

## Deferred

- Revisit browser cookie authentication after a shared custom domain or verified same origin proxy is available (from spec 0001).

