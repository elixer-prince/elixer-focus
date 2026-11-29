# Scope: Elixer Focus System (backend)

Laravel API backend. The existing default skeleton is Laravel 12.35.0, but its API foundation should target Laravel 13 before auth or persistence moves server side.

**Build approach:** Skateboard (MVP first; ship the thinnest usable whole, then grow).
**Workflow:** Prototype (just /develop, no separate verify or test steps). Fastest path for infrastructure work. Project default level of rigor.

_These are recommendations to keep your build orderly, not requirements. Skip anything that does not fit: if you already know how to build a feature, use /develop and skip /architect. You decide when a feature is done._

## At a glance

| #   | Feature                    | Phase       | Status  |
| --- | -------------------------- | ----------- | ------- |
| 1   | Laravel API foundation     | Foundation  | in-progress |
| 2   | Auth API (tokens)          | Slice 1     | planned |
| 3   | Task sync API              | Slice 2     | planned |

## Foundations

### 1. Laravel API foundation · in-progress

Use Laravel 13 for the API foundation, upgrading the existing Laravel 12.35.0 skeleton with the official 13.x upgrade guide. Confirm PHP 8.3 or later and Composer dependency compatibility before building endpoints. The backend is a default skeleton with no API routes in routes/api.php (file does not exist), no API controllers beyond the base Controller.php, and no Sanctum or Passport for token auth. The scope says auth is in progress on the web side, but the backend has nothing to authenticate against yet. This includes creating routes/api.php with the API route prefix, adding Laravel Sanctum for SPA token auth (lighter than Passport, fits the stack), wiring up bootstrap/app.php to load API routes with CORS middleware, adding the users migration password reset and email fields if not present, and creating a health check endpoint (/api/health) for CI verification.

**Done when:** API runs on Laravel 13 with compatible PHP and dependencies, routes load, CORS is configured, Sanctum is installed for token auth, and /api/health returns a response.

**Spec**: [0001](../../specs/backend/0001-laravel-api-foundation/index.md)

- [x] Design it (spec): `/architect laravel api foundation`
- [ ] Build it: `/develop laravel api foundation`
  - [ ] Upgrade to Laravel 13 and PHP 8.3, then resolve compatible dependencies (AC-1)
  - [ ] Add API routes, the health envelope, and Sanctum bearer support while keeping the token migration unapplied to persistent databases (AC-2, AC-4, AC-5)
  - [ ] Configure the exact CORS origin allowlist, methods, and headers (AC-3)
  - [ ] Add and run backend coverage for health, CORS, Sanctum middleware, migration state, and runtime compatibility (AC-1, AC-2, AC-3, AC-4, AC-5)

code in `backend/`

## Slice 1: auth

### 2. Auth API (tokens) · planned · needs a decision

Login/signup endpoints issuing bearer tokens for the web client.

**Done when:** web client can auth against the API.

- [ ] Design it (spec): `/architect auth api`

## Slice 2: sync

### 3. Task sync API · planned · needs a decision

Persist and sync tasks server-side.

**Done when:** tasks sync between devices.

- [ ] Design it (spec): `/architect task sync api`

## Deferred

- Revisit browser cookie authentication after a shared custom domain or verified same origin proxy is available (from spec 0001).

