# 0001. Laravel API foundation rationale

## Context

The backend is a Laravel 12 skeleton whose Composer requirements currently allow PHP 8.2. It has no `routes/api.php` or CORS configuration, and `bootstrap/app.php` exposes Laravel's `/up` health route. The backend root route already returns the project's JSON envelope, and the web Axios client calls `/api` and attaches a bearer token from `localStorage`.

The backend scope calls for Laravel 13, API routes, Sanctum, CORS, and `/api/health`. The API response envelope and Neon database are already decided in separate specs. The Auth API is a later feature and will add sign in behavior. The web app currently uses a Vercel alpha hostname, and there is no shared custom domain for browser cookies.

## Options considered

### Option 1: Bearer tokens for the alpha

Use Sanctum personal access tokens for the web and mobile clients now, then consider browser cookies after a shared domain or verified proxy is available. This matches the web client's current request behavior and does not require a paid domain. (basis: `web/src/config/axios.ts`, the engineer's domain constraints, and the installed Sanctum authentication skill)

**Pros**:

- Works with the current alpha host arrangement and the existing Axios bearer header.
- One transport can serve web and mobile clients while the API host remains undecided.
- Keeps the foundation small and leaves cookie specific CSRF and stateful domain setup for when it can be verified.

**Cons**:

- A token in browser `localStorage` is readable by JavaScript and vulnerable to theft if cross site scripting occurs.
- The Auth API must define token expiry and revocation before issuing tokens.
- A later move to browser cookies needs deliberate client and API changes.

### Option 2: Browser cookies after a shared domain is ready

Wait to enable browser login until the web and API share a site domain, then use Sanctum session cookies for the browser and bearer tokens for mobile. (basis: Laravel Sanctum guidance and the engineer's preference for a future custom domain)

**Pros**:

- Browser session cookies can be `HttpOnly`, reducing direct access from JavaScript.
- Fits Sanctum's first party browser session model and keeps mobile on personal access tokens.

**Cons**:

- It does not provide a working browser login for the current alpha unless a shared domain or proxy is available first.
- Cookie, CSRF, trusted stateful domain, and credentialed CORS settings depend on the final host arrangement.

### Option 3: Proxy the API through the Vercel web origin

Route API and CSRF requests through the web origin, then use browser cookies without buying a domain. This could preserve a same origin browser flow, but depends on the selected API host and correct proxy behavior. (basis: the current Vercel alpha deployment and the lack of a selected API host)

**Pros**:

- Could make browser cookie authentication possible without purchasing a domain.
- Keeps the browser on one origin if all relevant routes and cookie behavior are forwarded correctly.

**Cons**:

- Adds a proxy and cookie forwarding configuration that has not been selected or verified.
- It couples authentication behavior to Vercel routing and still requires the Laravel API host to be chosen.

## Rationale

Bearer tokens are the only option that works with the existing web client and an independently hosted API without requiring a domain purchase or an unverified proxy. The current Axios client already reads a token and sends an `Authorization: Bearer` header, while the API host is not yet selected. Sanctum supports the token path, and the same API can serve mobile clients. (basis: `docs/scope/backend/scope.md`, `web/src/config/axios.ts`, and Laravel Sanctum guidance checked during the design conversation)

The engineer's earlier preference for hybrid authentication remains a reasonable future direction, not a requirement for this alpha. Do not configure cookies on a shared `vercel.app` domain. Keep the foundation on bearer transport and revisit browser cookies only after a shared custom domain or a verified same origin proxy exists. Accept the local storage exposure explicitly, and make token expiry, revocation, and secure mobile storage decisions in the Auth API feature. (basis: the engineer's answers, the installed Sanctum authentication skill, and browser same site cookie isolation practices)

## References

**Project sources** (verifiable, in this repo):

- `docs/scope/backend/scope.md`
- `docs/specs/_root/0001-api-response-envelope.md`
- `docs/specs/_root/0003-production-database/index.md`
- `backend/bootstrap/app.php` and `backend/routes/web.php`
- `web/src/config/axios.ts`
- `laravel-sanctum-api-auth` in `.agents/skills/laravel-sanctum-api-auth/`

**Practices & standards**:

- Explicit CORS origin allowlisting and least privilege for browser access
- Browser same site cookie isolation and CSRF protections for cookie based authentication
- Keep bearer tokens out of JavaScript readable storage when the client and hosting model can support a safer alternative

**Links** (web verified only, `sources+links` level only):

- None verified.