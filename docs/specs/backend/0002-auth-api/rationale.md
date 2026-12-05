## Context

> ⚠️ Premise note: This feature joins account lifecycle, email delivery, and retention. They are coupled in the existing web client contract and one backend scope row, so this spec keeps them together. It does not settle the broader User Accounts decision, mobile screen storage, mobile deep links, or data sync. Confirm the shared identity contract before mobile clients or sync depend on it.

The backend is a Laravel 13 API with Sanctum installed, an exact CORS allowlist, and a shared response helper. `User` already uses `HasApiTokens`, Laravel's hashed password cast, and notifications. The base migration creates users, password reset tokens, and database sessions; the separate Sanctum token migration has `expires_at` but has not been applied to persistent databases. The password broker is already configured for 60 minute token expiry and a 60 second reset request throttle.

The web client has a detailed contract for signup, email verification, login, logout, current user, and password recovery. It uses bearer tokens and fixed web routes. The API routes currently contain only health, the response helper does not normalize framework exceptions, and the exception configuration is empty. The mail configuration has a Resend transport entry but `composer.json` does not yet include `resend/resend-php`; `MAIL_MAILER` defaults to `log`. The database queue and failed job tables exist, while the local Composer worker script uses one attempt. Hosted account data would be valuable and the root scope requires tested recovery before relying on Neon as its only copy. The API host is not yet selected.

The backend scope sets this feature to the Prototype workflow tier. No throughput target or peak request volume is recorded, so the initial design assumes the current alpha workload and uses the existing database queue and rate limits without additional scale infrastructure.

## Options considered

### Option 1: Existing Laravel and Sanctum with Resend

Implement the client contract in the existing Laravel application, use Sanctum tokens and Laravel's password broker and email verification contract, and send repository owned mail through the Resend transport. (basis: `backend/AGENTS.md`, backend spec `0001`, web spec `0016`, and the installed Sanctum skill)

**Pros**:

* Reuses the API, database, token library, and response contract already in the repository.
* Shares one bearer API across web and mobile without a second identity store.
* Resend has a documented Laravel integration and idempotency support for retrying email requests. (basis: Laravel 13 mail documentation and Resend documentation)

**Cons**:

* The team remains responsible for endpoint security, email content, queue operation, audit retention, and database recovery.
* Real delivery requires a Resend account, API secret, verified sender domain, queue worker, and host scheduler.
* The selected idempotency behavior needs a small Laravel transport extension because the existing mail transport entry does not define a per message idempotency key.

### Option 2: Existing Laravel and Sanctum with Postmark

Keep the same API and account implementation, but use Postmark as the transactional mail provider. (basis: current Laravel mailer documentation)

**Pros**:

* Postmark is focused on transactional email and has a Laravel compatible mail transport.
* The API and database design would remain unchanged if the provider were selected.

**Cons**:

* The team would still need to operate the Laravel queue and configure a separate provider account.
* It does not reuse the selected Resend integration and would require different credentials and provider setup.

### Option 3: Existing Laravel and Sanctum with Amazon SES

Keep the same API and account implementation, but use the AWS SES mail transport. (basis: current Laravel mailer documentation)

**Pros**:

* SES is a proven transactional mail service and fits teams already operating AWS.
* Laravel documents a supported transport for it.

**Cons**:

* The project has no AWS mail configuration, so sender approval, region, credentials, and delivery operations add setup work.
* SES does not remove the need for the Laravel queue, audit policy, or account recovery path.

### Option 4: Hosted identity service

Move registration, verification, password recovery, and token issuance to an external identity provider, then adapt the Laravel API and both clients to that provider. (basis: existing user schema and web client API contract)

**Pros**:

* The provider can own account workflows and some operational security concerns.
* It may reduce backend implementation if multiple login methods become a near term requirement.

**Cons**:

* It introduces another identity source and changes the existing endpoint and user ownership model.
* No such provider is already part of this stack, and it would not eliminate audit, backup, authorization, or client integration work.

## Rationale

Option 1 is the smallest coherent fit for the actual contract. Laravel, Sanctum, the user fields, API envelope, and database queue already exist, and the web client is built around bearer tokens. A hosted identity provider would create a second identity boundary before there is a requirement for OAuth, multifactor authentication, or an external account directory. Custom token primitives would add avoidable security risk when Sanctum is already installed.

Resend is selected because Laravel documents its mail transport and the project already has a Resend mailer entry. The existing database queue avoids another infrastructure service, while encrypted jobs, stable provider idempotency keys, bounded retries, and failed job pruning address the risk of queuing authentication links. The development worker must be updated from one attempt to three, and framework exceptions must be mapped into the response envelope. Production writes remain gated because the recovery path for hosted account data is not yet proven. (basis: `backend/composer.json`, `backend/config/mail.php`, `backend/config/queue.php`, `backend/bootstrap/app.php`, backend spec `0001`, the root scope, and Resend's idempotency documentation)

## References

**Project sources** (verifiable, in this repository):

* `backend/AGENTS.md` for Laravel, Sanctum, response, database, and migration conventions.
* `backend/composer.json`, `backend/config/auth.php`, `backend/config/mail.php`, and `backend/config/queue.php` for installed packages, reset expiry, mail transport, and queue defaults.
* `backend/app/Models/User.php`, `backend/app/Http/Controllers/ApiResponse.php`, `backend/bootstrap/app.php`, and `backend/routes/api.php` for the user model, response helper, exception setup, and current API routes.
* `backend/database/migrations/0001_01_01_000000_create_users_table.php`, `backend/database/migrations/0001_01_01_000002_create_jobs_table.php`, and `backend/database/migrations/2026_11_29_054257_create_personal_access_tokens_table.php` for existing schema.
* `docs/specs/backend/0001-laravel-api-foundation/index.md` for the Laravel and bearer token foundation.
* `docs/specs/web/0016-auth-login-signup/index.md` for the endpoint and client behavior contract.
* `docs/specs/_root/0001-api-response-envelope.md` for JSON success and error shapes.
* `docs/specs/_root/0003-production-database/index.md` and `docs/scope/_root/scope.md` for Neon migration and recovery constraints.
* `docs/scope/backend/scope.md` for feature scope, Skateboard approach, and Prototype workflow tier.

**Practices & standards**:

* Least privilege for bearer token abilities.
* Idempotency keys for retryable external email sends.
* Data minimization for authentication audit records.
* Encryption for queued jobs containing credentials or signed access links.

**Links** (web verified during the design conversation):

* Laravel 13 mail: https://laravel.com/framework/docs/mail
* Resend with Laravel: https://resend.com/docs/send-with-laravel
* Resend idempotency keys: https://resend.com/docs/dashboard/emails/idempotency-keys