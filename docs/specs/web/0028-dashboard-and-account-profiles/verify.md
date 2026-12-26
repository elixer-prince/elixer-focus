# Verify: Dashboard and account profiles · spec 0028

_These scenarios define implementation verification for the later build. They do not claim that the Dashboard, profile API, or route split is implemented by this architecture artifact._

## Dashboard UI

- [ ] With empty session and task stores, open `/my/dashboard`. Confirm the activity summaries show empty/zero states and no character bars imply measured traits. → AC-1, AC-4, AC-6
- [ ] Add focus sessions across consecutive local days and complete tasks. Confirm total focus time, task count, and current/highest streak match the underlying records. → AC-1
- [ ] Add tracked idle intervals and distraction reasons. Confirm recent activity and reason summaries reflect those records and explain that overlapping reasons may share interval time. → AC-2
- [ ] Add a goal persona using qualitative beliefs, skills, or characteristics, reload, and confirm it persists separately from activity evidence. Confirm activity changes do not create or alter persona traits. → AC-3, AC-4
- [ ] Follow Dashboard links to existing task, timer, calendar, journal, and distraction areas. Confirm no new unmodeled metric is implied by those links. → AC-5

## Account Profile and public preview

- [ ] Open `/my/profile` signed out, sign in, and confirm the requested canonical URL is restored. → AC-7, AC-16
- [ ] Set a valid username and profile display name/bio. Confirm the editor updates only the signed-in account's profile record and leaves account authentication name and email unchanged. → AC-7
- [ ] Try uppercase variants, invalid characters/length, an existing account username, and each reserved demo handle. Confirm values normalize or validation rejects them as specified. → AC-8
- [ ] Fetch a known account profile as a signed-in viewer. Confirm the public response contains only username, display name, and bio; confirm the rendered account profile uses the default avatar and does not display email, account metadata, theme, productivity, or local data. → AC-9
- [ ] Open the owner's `/u/:username/profile` route. Confirm it is read only and has an owner-only link to `/my/profile`; open another account profile and confirm no edit control appears. → AC-10
- [ ] With legacy `profile-storage` values and no account profile, decline import and confirm no values are sent; repeat and explicitly import, then confirm only display name and bio are copied. Confirm existing account profiles are never silently overwritten and the local store remains intact. → AC-11
- [ ] Open known demo usernames and an unknown username. Confirm known demos retain their catalog identity and unknown handles show not found without cross-user substitution. → AC-12

## Routes and navigation

- [ ] Open `/my` and confirm history replacement to `/my/dashboard`; directly open and refresh `/my/dashboard`. → AC-13
- [ ] Open `/profile` and confirm history replacement to `/my/profile`; verify the destination requires sign-in. → AC-14
- [ ] Compare desktop and mobile main navigation signed out and signed in. Confirm Dashboard remains in the former Profile position and Profile is appended last only when signed in. → AC-15
- [ ] Open `/u/:username/profile` signed out, sign in, and confirm the original canonical profile path is restored. → AC-16
- [ ] Open `/settings` and confirm history replacement to `/settings/themes`; verify neither Dashboard nor the account Profile editor renders in Settings. → AC-17
- [ ] Directly open existing personal/Settings subroutes and an unknown `/my/` child. Confirm destinations and not-found behavior remain unchanged. → AC-18

## Acceptance-criteria coverage

- AC-1–AC-6: Dashboard UI scenarios.
- AC-7–AC-12: Account Profile and public preview scenarios.
- AC-13–AC-18: Routes and navigation scenarios.