# Railway Trial deployment

This guide prepares the production API for a gated, time limited site test. It does not enable hosted authentication or apply migrations. Keep `AUTH_API_ENABLED=false` until the backup and production readiness checks below are complete.

## Current deployment status (2026-12-05)

All three services are deployed on Railway from `elixer-prince/elixer-focus` branch `alpha` with root directory `/backend` and Dockerfile `/backend/Dockerfile`: the API (`railway.json` settings applied directly, config as code is not enabled), `worker` (`php artisan queue:work database --sleep=3`), and `scheduler` (`php artisan schedule:work`). All three share the same 30 application variables. `QUEUE_CONNECTION`, `CACHE_STORE`, and `SESSION_DRIVER` are `database`; `APP_DEBUG` is `false`; `AUTH_API_ENABLED` is `true` for the alpha site test. `MAIL_FROM_ADDRESS` uses the Resend test sender `onboarding@resend.dev`, which only delivers to the Resend account owner's address; replace it with a verified sender before onboarding real users. The independent backup gate passed on 2026-12-05 (verified restore drill plus a green scheduled backup workflow), and browser sign in was exercised on the real Vercel site.

## Services

Create three Railway services from the same repository and set `/backend` as each service's root directory:

| Service      | Config file                       | Purpose                                                                            |
| ------------ | --------------------------------- | ---------------------------------------------------------------------------------- |
| API          | `/backend/railway.json`           | Serves the Laravel API and its health endpoint.                                    |
| Queue worker | `/backend/railway.worker.json`    | Processes the existing database queue using each job's retry and backoff settings. |
| Scheduler    | `/backend/railway.scheduler.json` | Runs Laravel's scheduler for daily cleanup tasks.                                  |

Use the same `APP_KEY`, Neon runtime database, and application environment on all three services. The API service's `APP_URL` must be its Railway HTTPS origin. Set the same `WEB_APP_URL` and `SANCTUM_STATEFUL_DOMAINS` on each service so queued email links and browser sessions use the production web origin.

## Railway variables

Set these variables in Railway's environment settings for all three services. Replace the placeholders with private values from the hosting dashboards; do not put secrets in this file or source control.

```text
APP_ENV=production
APP_DEBUG=false
APP_KEY=<same Laravel key on all services>
APP_URL=https://<railway-api-origin>
AUTH_API_ENABLED=false
CORS_ALLOWED_ORIGINS=https://<vercel-production-origin>
DB_CONNECTION=pgsql
DB_URL=<Neon pooled runtime URL with sslmode=require>
RAILPACK_PHP_EXTENSIONS=pdo_pgsql
RAILPACK_SKIP_MIGRATIONS=true
QUEUE_CONNECTION=database
CACHE_STORE=database
SESSION_DRIVER=database
SESSION_LIFETIME=120
SESSION_DOMAIN=null
SESSION_SECURE_COOKIE=true
SESSION_HTTP_ONLY=true
SESSION_SAME_SITE=lax
MAIL_MAILER=resend
MAIL_FROM_ADDRESS=<verified Resend sender address>
MAIL_FROM_NAME=Elixer Focus
RESEND_API_KEY=<Railway secret>
WEB_APP_URL=https://<vercel-production-origin>
SANCTUM_STATEFUL_DOMAINS=<vercel-host-without-scheme>,localhost:5173,127.0.0.1:5173
```

Keep `SESSION_DOMAIN` unset or `null` so the cookie stays host only. `SANCTUM_STATEFUL_DOMAINS` contains host names and optional ports, not URL schemes. Configure `API_PROXY_ORIGIN` in Vercel as the Railway API origin without a trailing slash. The browser then reaches Laravel through the Vercel `/api/*` and `/sanctum/*` proxy paths.

Use the Neon pooled runtime URL here, not the direct migration URL. Do not configure automatic migrations or run `php artisan migrate` on the persistent database before the independent backup and restore test succeeds.

## Readiness gate before public signup

Keep `AUTH_API_ENABLED=false` while any item below is incomplete. This leaves account pages reachable with an unavailable message while the rest of the app remains usable to guests.

- The separate account backup and recovery feature has a documented export and restore path, and a restore has succeeded.
- Required existing migrations and database tables have been reviewed against the recovered database before applying any pending migration.
- The Resend sender and verification and password recovery email delivery have been tested.
- The queue worker processes queued email and retains the three attempt and backoff policy defined on `AuthEmail`.
- `APP_URL`, `WEB_APP_URL`, the exact CORS origin, the Sanctum stateful host, and the Vercel `API_PROXY_ORIGIN` point to the intended production origins.
- The Vercel proxy has been tested for `Set-Cookie`, CSRF cookies and headers, and session restoration in a browser.
- API, worker, and scheduler health and their shared Neon database and `APP_KEY` have been verified.

Only after every check passes should the deployment owner apply any required, reviewed migrations and set `AUTH_API_ENABLED=true` for the Railway API. Then verify registration, verification email, session login and restore, logout, password recovery, and guest routes on the real Vercel site. Do not enable public signup before the backup gate passes.

If the Railway Trial ends before the Render service and trigger are verified, set `AUTH_API_ENABLED=false` and keep guest access available.
