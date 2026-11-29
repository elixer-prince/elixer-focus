# Backend

## Overview

The Laravel application in this workspace provides the PHP API for the web and mobile clients. The API foundation is in progress: the repository currently declares Laravel 12 and PHP `^8.2`, while the accepted foundation spec targets Laravel 13 and PHP 8.3 or later. Treat the spec as the target contract, but confirm implementation in code before assuming routes, middleware, or Sanctum are present.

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
- Follow the [API foundation spec](../docs/specs/backend/0001-laravel-api-foundation/index.md) for the planned API routes, CORS allowlist, and Sanctum bearer authentication. Browser cookie authentication is deferred until a shared domain or verified same origin proxy is available.

## Gotchas

- The Composer `setup` script runs `php artisan migrate --force`. Confirm the selected database before running it, especially while the Sanctum token table migration is meant to remain unapplied to persistent databases.
- The current skeleton registers Laravel's `/up` health route and has no `routes/api.php`; `/api/health`, CORS configuration, and Sanctum are targets of the in progress API foundation, not assumptions about the current code.
- `composer test` clears Laravel's configuration before running the PHPUnit suite.

## Agent skills

- [laravel-best-practices](../.agents/skills/laravel-best-practices/): `laravel/boost`, Laravel configuration, migrations, security, and backend practices
- [laravel-sanctum-api-auth](../.agents/skills/laravel-sanctum-api-auth/): `neuraliq/laravel-sanctum-api-auth`, Sanctum bearer tokens and authentication patterns

## Related specs

- [Backend scope](../docs/scope/backend/scope.md)
- [API foundation](../docs/specs/backend/0001-laravel-api-foundation/index.md)
- [Production database](../docs/specs/_root/0003-production-database/index.md)

_Drafted by /audit from the repo, worth a quick human pass. Edit freely: once a line stops matching this draft, later runs treat it as curated and will flag rather than overwrite it._
