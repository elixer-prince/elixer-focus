# Verify: Laravel API foundation · spec 0001 · updated 2026-11-29

_Steps derived from spec 0001 acceptance criteria. `/check verify` runs these; `/test` locks the durable ones._

## UI / manual

- [ ] Request `GET /api/health` without credentials while database access is unavailable → expect HTTP 200 with `success: true`, `message: "API is running"`, and `data.status: "ok"` → AC-2
- [ ] After setting `CORS_ALLOWED_ORIGINS` to the exact current Vercel alpha origin in the hosted API environment, send an `OPTIONS /api/health` request from that origin with `Access-Control-Request-Method: POST` and `Access-Control-Request-Headers: Authorization,Content-Type` → expect HTTP 204, the exact allow origin, the specified methods and headers, and no credentials header → AC-3
- [ ] Send the same CORS preflight from an unlisted origin → expect no `Access-Control-Allow-Origin` header → AC-3
- [ ] Confirm the Sanctum token migration remains unapplied to persistent databases; only run it against the isolated in memory test database → AC-5

## Commands

- [ ] `php artisan --version` and `composer check-platform-reqs --lock` → Laravel 13 and compatible PHP requirements → AC-1
- [ ] `php artisan route:list --path=api` → only the planned `GET|HEAD api/health` endpoint is registered → AC-2
- [ ] `composer test` → all backend tests pass, including missing, invalid, and valid bearer token checks, public health access, and disabled stateful cookie middleware → AC-1, AC-2, AC-3, AC-4, AC-5
- [ ] `php artisan test --filter=SanctumApiFoundationTest` → Sanctum bearer auth behaves as expected and the token table exists only in `:memory:` SQLite → AC-4, AC-5

## Acceptance-criteria coverage

AC-1 is covered by the PHP and Laravel constraints, runtime version, and Composer platform check. AC-2 is covered by the route listing and exact health envelope checks. AC-3 is covered by exact origin allow and deny preflight checks. AC-4 is covered by bearer token authentication tests and the stateful middleware check. AC-5 is covered by the isolated in memory migration test and the prohibition on applying it to persistent databases.