# Render Free deployment

> Status `2026-12-05`: cutover complete and Railway retired. The `elixer-focus-api` web service is live on Render Free from branch `alpha`, cron-job.org calls `/api/system/tick` every minute, `AUTH_API_ENABLED=true`, and the Vercel site reaches the API directly through `VITE_BASE_API_URL` (the `/api` proxy rewrites are unused). Sign in, session restore, and password reset email were verified on the real site. The Railway project has been deleted; the same Neon database and `APP_KEY` carried the cutover.

The root `render.yaml` defines one Render Free web service using this workspace's Dockerfile. It uses the existing Neon database, database queue, and Resend setup. It does not create a worker or cron service; a protected HTTP trigger runs bounded queue work and Laravel's scheduler.

## Deploy the service

Create a Render Blueprint from the repository root and apply `render.yaml`. The service uses `/api/health` for its health check and binds Apache to Render's `PORT` value.

Supply the values marked `sync: false` in Render's environment settings. The database URL must be Neon’s pooled runtime URL with `sslmode=require`; do not use the direct migration URL for runtime traffic. Set `APP_URL` to the Render HTTPS origin, and set `WEB_APP_URL` and `SANCTUM_STATEFUL_DOMAINS` to the exact production Vercel origin. Set `CORS_ALLOWED_ORIGINS` to a comma separated list containing the exact production Vercel origin and `app://elixer-focus`; keep all existing approved origins and do not use wildcards. `SANCTUM_STATEFUL_DOMAINS` contains the host only, without scheme or path. Leave `SESSION_DOMAIN` unset so the session cookie remains host only. The desktop app uses bearer tokens, so do not add its origin to the cookie stateful domain list.

Set `RESEND_API_KEY` and the verified `MAIL_FROM_ADDRESS` through Render's secret settings. Set `SYSTEM_TICK_SECRET` to a random value of at least 32 characters in the same secret store. Do not commit any of these values or place the tick secret in a URL.

Keep `AUTH_API_ENABLED=false`. The Blueprint intentionally sets it false and disables authentication until the independent account backup and restore test and all email, queue, redirect, CORS, URL, and proxy checks pass. Do not run pending migrations on Neon until the restore gate and migration review are complete.

## Configure cron-job.org

After the Render service is healthy, create a cron-job.org HTTP job with these settings:

- URL: `https://<render-origin>/api/system/tick`
- Method: `POST`
- Schedule: every minute
- Header: `Authorization: Bearer <the same SYSTEM_TICK_SECRET configured in Render>`
- Body: empty

The endpoint accepts only that configured secret. It rate limits failed credentials, acquires a shared database cache lock, processes at most ten queue jobs or twenty seconds of queue work, then runs the fixed Laravel `schedule:run` command. It ignores request bodies and cannot accept arbitrary Artisan commands. An overlapping call returns `already_running` without starting another worker or scheduler.

The queued `AuthEmail` job keeps its existing three attempts and backoff of 60 and 300 seconds. Do not change `QUEUE_CONNECTION=database` to `sync`; the trigger drains the existing database queue and runs the existing daily cleanup tasks.

A one minute request may keep the free web service awake for about 720 hours in a 30 day month, close to the stated 750 hour monthly allowance. This is an estimate, not an availability guarantee. If the trigger stops, queued email and scheduled cleanup may be delayed; check both the cron-job.org run history and Render logs.

## Smoke test and cutover

Before changing the Vercel API origin, verify the Render health endpoint, then check the tick endpoint with a missing and an incorrect secret (both must be rejected). Call it with the configured secret and confirm a successful response; also verify an overlapping call is skipped. Confirm the Neon connection, queued email processing, scheduled cleanup, and cookie and CSRF behavior through the Vercel proxy.

Only after the independent restore gate and production readiness checks pass should the deployment owner apply any required reviewed migrations and set `AUTH_API_ENABLED=true`. Then update Vercel's `API_PROXY_ORIGIN` to the Render origin and test registration, verification email, session login and restore, logout, password recovery, and guest routes on the real site. If Render, cron-job.org, or its production settings are not verified at cutover, keep hosted auth disabled and leave guest access available.

To rotate the tick secret, update `SYSTEM_TICK_SECRET` in Render and the matching cron-job.org header together. Never include the secret in logs, screenshots, URLs, or source control.
