# Temporary Railway API smoke test

This setup is only for a temporary API connectivity smoke test. It does not configure the API for account lifecycle testing or ongoing production use. For the gated Railway Trial site test with database sessions, queued email, and scheduled cleanup, use [the Railway Trial deployment guide](railway-trial.md). This smoke test keeps authentication disabled, runs no queue worker or scheduler, and does not apply database migrations.

## Railway service

Create a Railway service from this repository and configure it as follows:

- Root directory: `/backend`
- Config file: `/backend/railway.json`
- Generate a public domain for the service after the first deployment.

Railpack detects the PHP project from `composer.json`. Add these Railway variables before deploying:

```text
RAILPACK_PHP_EXTENSIONS=pdo_pgsql
RAILPACK_SKIP_MIGRATIONS=true
APP_ENV=production
APP_DEBUG=false
APP_KEY=<unique key generated for this temporary service>
AUTH_API_ENABLED=false
DB_CONNECTION=pgsql
DB_URL=<Neon pooled runtime URL with sslmode=require>
CORS_ALLOWED_ORIGINS=https://<exact production Vercel origin>
WEB_APP_URL=https://<exact production Vercel origin>
SESSION_DRIVER=file
CACHE_STORE=file
QUEUE_CONNECTION=sync
MAIL_MAILER=log
```

Set secrets in Railway's variable settings only. Do not commit `APP_KEY`, `DB_URL`, or any other secret. Generate a unique app key locally with `php -r 'echo "base64:" . base64_encode(random_bytes(32)) . PHP_EOL;'`, then enter its output directly in Railway. Use the Neon pooled runtime URL and runtime role, not the migration URL. Do not set `DB_MIGRATION_URL` for this test. The Vercel origin must be the exact deployed origin with no path or trailing slash, not a wildcard.

Deploy once, generate the Railway public domain, then set `APP_URL` to `https://<railway service domain>` and redeploy. The `/up` health check works before the public domain is added.

## Smoke checks

After the service deploys, check the API health response:

```sh
curl -fsS https://<railway service domain>/api/health
```

Check that the API permits the exact Vercel origin:

```sh
curl -i -X OPTIONS 'https://<railway service domain>/api/health' \
  -H 'Origin: https://<exact production Vercel origin>' \
  -H 'Access-Control-Request-Method: GET'
```

The response should include `access-control-allow-origin` with the exact Vercel origin, not `*`.

From the Railway service shell, verify the Neon connection with a read-only query:

```sh
php artisan tinker --execute='DB::select("select 1 as ok");'
```

Do not run `php artisan migrate`, register or log in through the API, or enable `AUTH_API_ENABLED` during this test. The health endpoint does not itself check the database; the shell query is the separate database check.

## Temporary limitations and removal

This service uses Railway's free allowance, which can sleep and has limited usage. It is suitable for the smoke test only, not for relying on a continuously available API. This setup has no background worker or scheduled task service. Delete the temporary smoke test service when its connectivity check is complete. Do not use this configuration for the production account lifecycle test; follow `railway-trial.md` instead.

Railway references: [config as code](https://docs.railway.com/config-as-code), [health checks](https://docs.railway.com/deployments/healthchecks), and [Railpack PHP](https://railpack.com/languages/php).
