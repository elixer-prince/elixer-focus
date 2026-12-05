# Web Auth Feature Guidance

Follow [spec 0016](../../../../docs/specs/web/0016-auth-login-signup/index.md) for the auth flows and API contract.

- Keep session state and auth actions in `context/AuthContext.tsx`. Components should use `hooks/useAuth.ts` rather than reading browser storage or calling auth endpoints directly.
- Keep endpoint calls in `services/auth-api.ts` and token access in `services/auth-storage.ts`. Persist only the bearer token; keep passwords, reset tokens, and user profiles out of browser storage.
- Auth requests skip global Axios error handling so form errors do not trigger global toasts or clear an existing session on login failure.
- Auth routes live in `web/src/app/routes/auth/` and are registered explicitly in `web/src/app/router.tsx`.
- Keep auth tests beside the feature in `__tests__/` directories.

_Drafted by /sync from the introducing change, worth a quick human pass._
