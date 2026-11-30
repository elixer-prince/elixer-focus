# Scope: Elixer Focus System (repo wide)

Cross workspace concerns for the monorepo: shared packages, tooling, CI, and infrastructure. Ambitious vision to scale like Instagram or TikTok, currently in Prototype phase with increasing rigor as the product grows.

**Build approach:** Skateboard (MVP first; ship the thinnest usable whole, then grow).
**Workflow:** Prototype (just /develop, no separate verify or test steps). Fastest path for infrastructure work. Project default level of rigor.

_These are recommendations to keep your build orderly, not requirements. Skip anything that does not fit: if you already know how to build a feature, use /develop and skip /architect. You decide when a feature is done._

## At a glance

| #   | Feature                    | Phase       | Status  |
| --- | -------------------------- | ----------- | ------- |
| 1   | Monorepo tooling           | Foundation  | done    |
| 2   | Shared code package        | Foundation  | done        |
| 3   | CI/CD improvements         | Foundation  | done    |
| 4   | Production database        | Foundation  | done    |
| 5   | User accounts              | Foundation  | planned |
| 7   | Account data backup and recovery | Slice 1     | planned |
| 6   | Account data sync          | Slice 1     | planned |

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

### 5. User accounts · planned · needs a decision · from spec 0016

Design account access for web and mobile, with an identity model both apps can use and safe session handling for each client.

**Done when:** accounts can be created and signed into from web and mobile, each app can access the authenticated identity, and session credentials are handled for that platform.

- [ ] Design it (spec): `/architect user accounts` (from spec 0016)

### 7. Account data backup and recovery · planned · needs a decision · from spec 0003

Define independent exports and a tested restore path for hosted account data before Neon becomes its only copy. This prerequisite was identified by spec 0003 and must be completed before account data sync relies on Neon for valuable data.

**Done when:** the export schedule, retention, protected storage, and restore procedure are documented, and a restore succeeds before account data sync depends on Neon as the only copy.

- [ ] Design it (spec): `/architect account data backup and recovery`

code in `backend/`

### 6. Account data sync · planned · needs a decision · from spec 0016

Define Task, Subtask, and timer settings ownership and sync across web and mobile, including what happens to local data when a user signs in.

**Done when:** signed in users can access their task and settings data across devices, and the pre account local data migration path is clear. Do not rely on Neon as the only copy of valuable data until feature 7 has a tested restore path.

- [ ] Design it (spec): `/architect account data sync` (from spec 0016)

## Deferred

- Select the Laravel API hosting platform before deployment. Co locate it with Neon in Europe where possible, or revisit the database region and network access (from spec 0003).
- Reassess Neon Free limits, recovery, availability, and region before public launch or when approaching plan limits. Do not enable automatic paid upgrades (from spec 0003).

