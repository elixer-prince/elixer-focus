# Backend

## Overview

The Laravel application in this workspace provides the PHP API for the web and mobile clients. It runs Laravel 13 on PHP 8.3 or later, with API routes, a public `/api/health` endpoint, an exact origin CORS allowlist, and Sanctum bearer authentication. Login and registration endpoints remain out of scope; follow the API foundation spec for migration constraints.

## Key files

| File                                          | Owns                                                               |
| --------------------------------------------- | ------------------------------------------------------------------ |
| `composer.json`                               | PHP and Laravel requirements, setup, development, and test scripts |
| `bootstrap/app.php`                           | Route, middleware, exception, and health route registration        |
| `routes/web.php`                              | Current web routes and the root JSON response                      |
| `app/Http/Controllers/ApiResponse.php`        | Helpers for the shared API response envelope                       |
| `config/database.php`                         | SQLite and PostgreSQL runtime and migration connections            |
| `phpunit.xml`                                 | PHPUnit suites and in memory SQLite test configuration             |
| `tests/Feature/DatabaseConfigurationTest.php` | Database connection defaults and TLS requirements                  |

## Conventions

- Follow Laravel conventions and the four space indentation in `.editorconfig`. Laravel Pint is available for PHP formatting.
- Keep API responses aligned with the [API response envelope spec](../docs/specs/_root/0001-api-response-envelope.md) and the helpers in `ApiResponse`.
- Keep SQLite as the local and test database. PHPUnit uses in memory SQLite and feature tests use `Tests\TestCase`.
- Hosted PostgreSQL runtime traffic uses the pooled `DB_URL`; migrations use the separate direct `DB_MIGRATION_URL`. Both connections require `sslmode=require`. Keep these values private to the backend.
- Keep the API routes, `CORS_ALLOWED_ORIGINS` allowlist, and Sanctum bearer authentication aligned with the [API foundation spec](../docs/specs/backend/0001-laravel-api-foundation/index.md). Browser cookie authentication is deferred until a shared domain or verified same origin proxy is available.

## Gotchas

- The Composer `setup` script runs `php artisan migrate --force`. Confirm the selected database before running it, especially while the Sanctum token table migration is meant to remain unapplied to persistent databases.
- The public `/api/health` route does not require the database. Confirm `CORS_ALLOWED_ORIGINS` includes the exact hosted frontend origin before deployment; wildcard origins and credentialed cookies are disabled.
- `composer test` clears Laravel's configuration before running the PHPUnit suite.

## Agent skills

- [laravel-best-practices](../.agents/skills/laravel-best-practices/): `laravel/boost`, Laravel configuration, migrations, security, and backend practices
- [laravel-sanctum-api-auth](../.agents/skills/laravel-sanctum-api-auth/): `neuraliq/laravel-sanctum-api-auth`, Sanctum bearer tokens and authentication patterns
- [resend](../.agents/skills/resend/): `resend/resend-skills`, Resend email delivery, templates, idempotency, and provider operations
- [email-best-practices](../.agents/skills/email-best-practices/): `resend/resend-skills`, transactional email security, deliverability, retries, and accessibility

MCP servers: `Resend MCP` (recommended)

## Related specs

- [Backend scope](../docs/scope/backend/scope.md)
- [API foundation](../docs/specs/backend/0001-laravel-api-foundation/index.md)
- [Auth API](../docs/specs/backend/0002-auth-api/index.md)
- [Production database](../docs/specs/_root/0003-production-database/index.md)

_Drafted by /audit from the repo, worth a quick human pass. Edit freely: once a line stops matching this draft, later runs treat it as curated and will flag rather than overwrite it._
