# Rationale: Web authentication client · spec 0016

## Context

> Premise note: This feature enables accounts, but it does not deliver the cross device data transfer identified as the main goal. That belongs to the separate Account Data Sync feature. The shared identity decision and backend Auth API also remain separate work, so this spec defines only the web client contract and depends on those decisions.

The web app is a React 19 and Vite application. Its router already has placeholder routes at `/auth/login` and `/auth/signup`, and its Axios client sends a bearer token from `localStorage`. The current `Auth` layout is a placeholder; `docs/design.md` describes the centered auth layout and shared form controls to build. The backend currently exposes only `/api/health`; it has an existing `User` model, Sanctum token support, a common API response envelope, and no login or registration endpoints. The API foundation defers cookie auth until the web and API have a shared domain or verified same origin proxy.

The web scope is in progress and asks for optional login and signup. The user confirmed that all app routes must remain public during the alpha. They also chose email verification, password recovery, a persistent web session, and a separate backend API feature. Account data sync, shared web and mobile identity design, account management, and the later UI overhaul remain outside this web feature.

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

## Rationale

The web app already sends bearer tokens, the backend already has Sanctum, and the project has a shared response envelope. The API foundation defers cookie auth until a shared domain or verified same origin proxy exists, so bearer tokens are the usable path for this alpha. A small `AuthProvider` should own token access and session state while the nav and forms consume one context contract. The user record stays in memory; the only persisted auth value is the token. The shared identity still needs its own decision. Because the API and email sender do not exist yet, the web feature defines their required contract without taking ownership of their implementation.

The app is in alpha and the user explicitly chose public routes and optional accounts. The selected scope creates an account foundation without pretending that account creation moves existing tasks, journal entries, settings, or other local data. The hosted provider option would add a service before the current Laravel API has had a chance to serve the requirement.

## References

* `docs/design.md` for the centered auth layout and shared controls.
* `AGENTS.md`, `web/AGENTS.md`, and `backend/AGENTS.md` for repository conventions and existing API context.
* No external references were used.