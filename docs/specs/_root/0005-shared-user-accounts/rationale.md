# 0005 · Shared user accounts: rationale

_Decision record for [index.md](index.md)._

## Context

Web authentication already shipped through backend spec 0002 and web spec 0016. The Expo app is still the starter template with no auth code, and the account data sync feature is planned next. Without a written shared contract, the mobile auth work and the sync spec could each invent their own identity fields, token rules, or abilities, and the platforms would drift apart.

The decision needed is narrow: confirm the identity fields and the session contract that both platforms share, so later features treat them as fixed. Everything load bearing already exists in the backend; this spec records it as the contract rather than re opening the auth design.

## Options considered

### Option 1: Ratify the shipped Sanctum contract

Use the backend Auth API exactly as built in spec 0002 as the shared contract for both platforms: same endpoints, same identity fields, same token rules, same abilities.

**Pros**:

* Zero new backend work; the contract is already implemented and covered by feature tests including the `mobile` device label.
* One auth design to reason about; sync and mobile inherit fixed rules instead of proposing variants.

**Cons**:

* 30 day tokens mean mobile users re authenticate monthly, and there is no per device revocation until a later account management slice.

### Option 2: Add refresh tokens and shorter lived access tokens

Issue short lived access tokens plus rotating refresh tokens so sessions can be extended without re entering credentials.

**Pros**:

* Finer grained revocation and better token hygiene.

**Cons**:

* New token storage, rotation, and reuse detection logic with real failure modes, for a Prototype workload with no measured session problem.

### Option 3: Platform scoped abilities and session management endpoints now

Name abilities per platform and add endpoints to list or revoke sessions per device.

**Pros**:

* Ready made boundary for the sync spec and future account management.

**Cons**:

* Guesses at sync requirements before that spec exists; account management is already a planned later slice.

### Option 4: Finer device labels

Accept labels such as `mobile-ios` and `mobile-android` in `device_name` for richer audit detail.

**Pros**:

* Slightly better audit granularity.

**Cons**:

* Widens the login validation contract and audit vocabulary for little operational gain.

## Rationale

The shipped Auth API already satisfies every requirement this feature needs: normalized unique email, verified only login, per device named tokens with narrow abilities, fixed 30 day expiry, account wide password reset revocation, generic responses, and audit labels for both platforms. Ratifying it costs nothing and removes the largest source of drift risk before mobile and sync are built. Refresh tokens and platform scoped abilities solve problems this project has not measured; adding them now would be speculative complexity on a Prototype workload. The one real cost accepted is monthly re authentication and no per device revocation until account management is scoped.
