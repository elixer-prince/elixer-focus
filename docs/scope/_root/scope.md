# Scope: Elixer Focus System (repo wide)

Cross workspace concerns for the monorepo. The current focus is a free, solo developer learning project with a web app, mobile companion, backend API, and planned Electron desktop companion.

**Build approach:** Skateboard (MVP first; ship the thinnest usable whole, then grow).
**Workflow:** GA (after /develop, run /check verify, /test, a fresh model /check review, then /document). Project default level of rigor.

_These are recommendations to keep your build orderly, not requirements. Skip anything that does not fit: if you already know how to build a feature, use /develop and skip /architect. You decide when a feature is done._

## At a glance

| #   | Feature                          | Phase       | Status      |
| --- | -------------------------------- | ----------- | ----------- |
| 1   | Monorepo tooling                 | Foundation  | done        |
| 2   | Shared code package              | Foundation  | done        |
| 3   | CI/CD improvements               | Foundation  | done        |
| 4   | Production database              | Foundation  | done        |
| 7   | Account data backup and recovery | Foundation  | done        |
| 5   | Production web sign in           | Slice 1     | done        |
| 8   | Shared user accounts             | Slice 2     | done        |
| 6   | Account data sync                | Slice 3     | in-progress |
| 9   | Session and idle history sync    | Slice 4     | planned     |

## Foundations

### 1. Monorepo tooling · done

Shared lint, format, and commit conventions with a root task runner across all workspaces. Root package.json now has lint-staged for pre-commit hooks, root scripts for lint/test/format across workspaces, and ESLint TypeScript project service config for better type awareness.

**Done when:** one command at the root runs lint, test, and format across web, app, and backend workspaces.

- [x] Build it: `/develop monorepo tooling`
- [x] Sync (record conventions): `/sync`

### 2. Shared code package · done

A shared TypeScript package at the repo root (packages/shared/) that both web and mobile apps import. Right now the web app and mobile app share zero code. Both use React and will need the same domain types (Task, TaskCategory), the same Zustand stores, and the same utility functions (e.g., getCurrentTimestamp). This eliminates duplication the moment the mobile app starts implementing tasks and the timer.

**Done when:** packages/shared/ exports types, stores, and utilities; both web/ and app/ import from it without duplication.

**Spec**: [0002](../../specs/_root/0002-shared-code-package.md)

**Code**: `packages/shared/`, `web/src/features/`, and `app/services/shared-stores.ts`.

- [x] Build it: `/develop shared code package`
  - [x] Register npm workspaces and expose package source, then wire both apps (AC-1, AC-2, AC-3)
  - [x] Share Task and Subtask logic while preserving web storage and coordinator behavior (AC-2, AC-4, AC-6)
  - [x] Share timer settings and wire Expo memory stores with UUID providers (AC-3, AC-4, AC-5, AC-6)
  - [x] Add package tests and root validation commands (AC-1, AC-3, AC-7)

### 3. CI/CD improvements · done

Expand the continuous integration pipeline beyond the existing Playwright E2E workflow. The lint-typecheck.yaml workflow runs lint, type check, and format check alongside independent web build and backend test jobs on push and PR. Playwright E2E tests run in their existing workflow on the same events.

**Done when:** CI runs backend tests, web type checked build, and web E2E tests in parallel on push and PR.

- [x] Build it: `/develop ci/cd improvements`

code in `.github/workflows/`

### 4. Production database · done

Decide on the production database for the Laravel backend. The backend uses SQLite for local dev and tests (per phpunit.xml), which is fine for development but inadequate for a multi device sync app at scale. For a product aiming to grow like Instagram or TikTok, the database choice now shapes the migration strategy, model design, and performance characteristics.

**Done when:** production database is decided, documented in a spec, and the backend .env.example and migrations reflect the choice.

**Spec**: [0003](../../specs/_root/0003-production-database/index.md)

- [x] Design it (spec): `/architect production database`
- [x] Build it: `/develop production database`
  - [x] Provision Neon Free and establish the PostgreSQL project, roles, and secrets (AC-1, AC-5)
  - [x] Add Laravel runtime and migration connections while preserving SQLite locally and in tests (AC-2, AC-3, AC-5)
  - [x] Apply and check the starter schema and safe migration behavior on Neon (AC-4, AC-5, AC-6)

code in `backend/`

## Identity and sync

### 7. Account data backup and recovery · done · from spec 0003

Define independent exports and a tested restore path for hosted account data before Neon becomes its only copy. This prerequisite was identified by spec 003 and must be completed before account data sync relies on Neon for valuable data.

**Done when:** the export schedule, retention, protected storage, and restore procedure are documented, and a restore succeeds before hosted authentication is enabled or account data sync depends on Neon as the only copy.

**Spec**: [0004](../../specs/_root/0004-account-data-backup-recovery/index.md)

- [x] Design it (spec): `/architect account data backup and recovery`
- [x] Build it: `/develop account data backup and recovery`
  - [x] Add the encrypted PostgreSQL archive, private R2 manifest, and required access credentials (AC-1, AC-2, AC-3, AC-7)
  - [x] Add locked scheduled and manual runs, retention, retries, and failure reporting (AC-5, AC-6, AC-10)
  - [x] Add the GitHub Actions protected tick trigger and production host configuration (AC-4)
  - [x] Prove recovery and monthly drills, then enforce the auth and sync gates and cost review (AC-8, AC-9, AC-11)
- [x] Verify it: `/check verify account data backup and recovery`
- [x] Test it: `/test account data backup and recovery`
- [x] Review it (fresh model): `/check review account data backup and recovery`
- [x] Document it: `/document account data backup and recovery`

code in `backend/app/Services/DatabaseBackup/`, `backend/app/Console/Commands/BackupDatabase.php`, `backend/app/Console/Commands/RestoreDatabaseBackup.php`, `backend/routes/console.php`, and `.github/workflows/database-backup.yaml`. Runbook: `docs/runbooks/account-data-backup-recovery.md`.

### 5. Production web sign in · done · from web spec 0016 and backend spec 0002

Bring the existing web auth flow to the deployed site using the configured production API. Start with the existing web account lifecycle; mobile sign in and cross device data remain later work.

**Done when:** a user can register, verify email, sign in, restore a session, sign out, and recover a password from the real site through the production API, while the rest of the app remains usable as a guest. Hosted authentication stays disabled until backup and restore succeed and production email, queue, trusted redirect, CORS, and site and API URLs are verified.

- [x] Design it (spec): `/architect production web sign in`
- [x] Build it: `/develop production web sign in`
  - [x] Complete Railway Trial readiness and verify the real site after the backup gate
  - [x] Prepare and smoke test Render cutover with the protected queue and schedule trigger

Web auth ships as bearer tokens through the same origin Vercel proxy (web spec 0016). Browser session cookies were implemented then removed after review as premature; that work is tracked under Deferred below.
- [x] Verify it: `/check verify production web sign in`
- [x] Test it: `/test production web sign in`
- [x] Review it: `/check review production web sign in`
- [x] Document it: `/document production web sign in`

Decision captured in [the production web sign in plan](../../../.junie/plans/production-web-sign-in.md).
Code in `backend/` and `web/`.

### 8. Shared user accounts · done

Define the shared identity model and per platform account access before mobile account features depend on the web API. Keep this decision separate from moving task and settings data across devices.

**Done when:** the account identity fields and web and mobile session contracts are documented before mobile account access or data sync is built.

**Spec**: [0005](../../specs/_root/0005-shared-user-accounts/index.md)

- [x] Design it (spec): `/architect shared user accounts`
- [x] Build it: `/develop shared user accounts`
  - [x] Verify backend contract coverage: device labels, token abilities, 30 day UTC expiry, per device logout, account wide reset revocation (AC-2 to AC-5, AC-9)
  - [x] Record the shared contract and confirm no schema or endpoint changes are needed (AC-1, AC-6 to AC-8)

code in `backend/app/Http/Controllers/Api/AuthController.php`, `backend/app/Services/AuthEmailService.php`, `backend/app/Http/Controllers/Api/VerifyEmailController.php`, and `backend/tests/Feature/AuthApiTest.php`; contract recorded in spec [0005](../../specs/_root/0005-shared-user-accounts/index.md)
- [x] Verify it: `/check verify shared user accounts`
- [x] Test it: `/test shared user accounts`
- [x] Review it (fresh model): `/check review shared user accounts`
- [x] Document it: `/document shared user accounts`

### 6. Account data sync · in-progress · from spec 0006

Provide signed in sync for the entities in spec 0006 across web and mobile, including migration of local data. The backend and web sync are built; Expo has a sync foundation with task, Subtask, and timer adapters, while its entity stores remain in memory. Signed in web users can also sync their selected built in theme across browsers.

**Done when:** signed in users can migrate and sync all entities in spec 0006 between web and mobile, with durable mobile entity storage, sign out behavior, and the full cross device flow verified. Signed in web browsers also converge on the account theme without a local default overwriting an existing account choice. Do not rely on Neon as the only copy of valuable data until feature 7 has a tested restore path.

**Spec**: [0006](../../specs/_root/0006-account-data-sync/index.md)

- [x] Design it (spec): `/architect account data sync`
- [ ] Build it: `/develop account data sync`
  - [x] Backend: sync tables, endpoint, wire contract, chunk handling, server cursor, singleton upserts, serverTime, rate limiting, and audit logging
  - [x] Web: sync store, BroadcastChannel coordinator, persisted outbox, feature adapters, migration, status UI, and sign out wipe
  - [x] Mobile foundation: SecureStore credentials, persisted outbox, foreground sync, and Task, Subtask, and timer adapters
  - [x] Backend and web: add the `theme_settings` singleton, account first reconciliation, web theme adapter, and preserve newer selections made during initial sync (AC-5, AC-12, AC-13, AC-20, AC-21, AC-28, AC-37, AC-38, AC-39, AC-40)
  - [ ] Mobile parity: durable entity storage, remaining feature adapters, full migration, and sign out wipe
  - [ ] Integration: full web and mobile sync cycle, web theme convergence and in flight selection race, remaining spec 0006 verification gaps (AC-1 to AC-7, AC-10, AC-11, AC-37 to AC-40), and align the shared accounts token abilities with the spec 0006 follow-up

code in `backend/app/Http/Controllers/Api/SyncController.php`, `backend/app/Services/SyncService.php`, `backend/database/migrations/`, `web/src/stores/theme.ts`, `web/src/config/themes.ts`, `web/src/features/countdown-timer/services/timer-coordinator.ts`, `web/src/features/countdown-timer/stores/session-history-store.ts`, `web/src/features/sync/`, and `app/services/sync/`.
- [ ] Verify it: `/check verify account data sync`
- [x] Test it: `/test account data sync`
- [x] Review it (fresh model): `/check review account data sync`
- [x] Document it: `/document account data sync`

## Slice 4: additional account data

### 9. Session and idle history sync · planned · from specs 0005 and 0024 follow-ups · needs a decision

Extend account sync to completed sessions, tracked intervals, and linked distraction reasons as one coherent unit. Decide migration, ownership, and cross device behavior before sending these local records to the server, as noted in web specs [0005](../../specs/web/0005-idle-session-overrun/index.md) and [0024](../../specs/web/0024-idle-distraction-tracking/index.md).

**Done when:** signed in users can sync completed sessions, tracked intervals, and linked distraction reasons across supported clients, preserving their relationships without orphaned records or partial migration.

- [ ] Design it (spec): `/architect session and idle history sync`

## Deferred

- Browser session cookie auth for web: session login and logout routes, CSRF support, password reset session revocation, and the cookie based `AuthContext` swap were implemented then removed after review as premature. Bearer tokens through the same origin Vercel proxy cover web for now. Revisit when the app work or the shared account session contract needs it (from the production web sign in plan, Steps 1 and 2).
- Verify the configured production API host can reach Neon and confirm co location before public launch (from spec 0003).
- Reassess Neon Free limits, recovery, availability, and region before public launch or when approaching plan limits. Do not enable automatic paid upgrades (from spec 0003).
