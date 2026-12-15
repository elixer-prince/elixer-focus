# AGENTS.md

Profile behavior is governed by `../../../../docs/specs/web/0004-profile-page/index.md`.

`stores/profile-store.ts` persists identity details. `utils/profile-data.ts` derives stats, activity, and badge state from the session, tracked interval, and task stores, including the task store's `taskHistory` of dismissed completed tasks. Keep derived calculations out of the identity store.

`components/DistractionSummary.tsx` presents reason totals derived from idle intervals and their linked local logs. Reason totals associate the full idle duration with each selected label, so do not present them as additive parts of total idle time. Recent activity includes idle intervals but never their private notes. See [spec 0024](../../../../docs/specs/web/0024-idle-distraction-tracking/index.md).

Components in `components/` present profile data. Shared store hooks are exported through `@/stores`.

Component and data tests live in `__tests__/`. Browser flows live in `web/e2e/profile.spec.ts`. Run web tests from `web/` with `npm run test -- --run`.

_Drafted by /sync from the introducing change, worth a quick human pass._
