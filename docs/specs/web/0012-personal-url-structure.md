# 0012. Personal URL structure

**Date**: 2026-11-26
**Status**: Accepted

## Summary

Keep the current user's Profile, Journal, Brain dump, Calendar, and Timer pages under `/my/`. The Feed stays at `/`, and Live pages stay under `/live`. The legacy `/timer` path redirects to `/my/timer`; legacy task URLs open the shared task drawer over Feed, without adding a separate Tasks page.

## Context

The web app uses React Router under a shared default layout. Profile, Journal, Brain dump, Calendar, and Timer use personal routes. Feed is at `/`, and the Live browser and session pages use `/live` routes. Task management is provided by a shared drawer, and legacy task URLs open it over Feed. Desktop and mobile navigation share one ordered list of page links.

The web scope calls for a consistent personal route group and defined behavior for existing URLs. The app is in alpha, with Feed and Live as top level social routes and Timer as a personal page. User identity and public page access are not part of this route change.

## Requirements

**User stories**:

- As a user, I want my personal pages under a predictable `/my/` route group so I can distinguish them from social routes.
- As a user, I want the Timer page at `/my/timer` and old `/timer` links to keep working.
- As a user, I want old page and task URLs to continue taking me to the right page or task drawer.

**Acceptance criteria** (the contract, each criterion is IDed and independently checkable):

- **AC-1**: The default app layout renders Profile, Journal, Brain dump, Calendar, and Timer at `/my/profile`, `/my/journal`, `/my/brain-dump`, `/my/calendar`, and `/my/timer`. Task management uses the shared drawer, not a separate Tasks page.
- **AC-2**: Visiting `/profile`, `/journal`, or `/calendar` redirects to the matching canonical `/my/` path and replaces the current history entry. Visiting `/timer` redirects to `/my/timer` and replaces the current history entry. Visiting `/tasks` or `/my/tasks` redirects to `/`, replaces the current history entry, and opens the shared task drawer.
- **AC-3**: Visiting `/my` triggers a client side React Router redirect to `/my/profile` and replaces the current history entry. No new overview page is added.
- **AC-4**: Desktop and mobile navigation use the same seven links in order: Timer (`/my/timer`), Feed (`/`), Live (`/live`), Journal (`/my/journal`), Brain dump (`/my/brain-dump`), Calendar (`/my/calendar`), and Profile (`/my/profile`). Tasks is not a navigation link.
- **AC-5**: `/` renders Feed, `/live` renders the Live browser, and `/live/:id` renders a session page. The Timer page is at `/my/timer`, `/timer` redirects there with history replacement, and `/tasks` and `/my/tasks` redirect to `/` and open the shared drawer. Feed has no Tasks button.
- **AC-6**: Existing authentication and settings routes remain unchanged.
- **AC-7**: An unknown child path under `/my/` uses the existing not found behavior.
- **AC-8**: Directly opening or refreshing any canonical `/my/` page path renders the matching existing page.
- **AC-9**: This change does not add an other user route or expose any page to other users. The separate profile contract uses `/u/:username/profile` as defined in [web spec 0027](0027-other-user-profiles.md), but this personal URL change does not implement that route.

## Options considered

### Option 1: Keep mixed paths and a Tasks page

Keep Profile, Journal, Calendar, and Tasks as pages at their current top level paths, with Brain dump as the only personal route.

**Pros**:

- No route or navigation changes are needed.
- Existing links and the separate Tasks page keep their current destinations.

**Cons**:

- Personal pages remain split between unrelated path shapes.
- The route structure does not match the planned personal workspace or leave a clear boundary for future social sections.

### Option 2: Put every page under `/my/`

Make Profile, Journal, Brain dump, Calendar, and Tasks pages under `/my/`, and redirect their old paths to the new locations.

**Pros**:

- Every productivity page follows one route pattern.
- The existing navigation and task page can continue to work as page based experiences.

**Cons**:

- Tasks remains a separate page even though the shared drawer is the task management experience.
- Removing the task page later would require another route and navigation change.

### Option 3: Keep personal pages under `/my/` and tasks in the shared drawer

Use `/my/` for Profile, Journal, Brain dump, Calendar, and Timer. Keep Feed at `/` and Live pages under `/live`. Keep task management in the shared drawer, and redirect both former task URLs to `/` with the drawer open.

**Pros**:

- Personal pages have one canonical path, and old URLs still lead users to their content or tasks.
- The existing shared drawer remains the single task management experience, with no data migration or new service.

**Cons**:

- Redirects add route configuration and need coverage in route tests. The task redirects also pass one time navigation state to Feed.
- This establishes a personal route convention before future user identity and public page rules are built.

## Decision

**Chosen option**: Option 3: Keep personal pages under `/my/` and tasks in the shared drawer

Use `/my/` for the current user's Profile, Journal, Brain dump, Calendar, and Timer pages. Redirect old paths for those pages with history replacement, including `/timer` to `/my/timer`. Keep Feed at `/` and Live browser and session pages under `/live`. Redirect `/tasks` and `/my/tasks` to `/` with history replacement and state that opens the shared drawer over Feed. Other user profiles use `/u/:username/profile` under the separate contract in [web spec 0027](0027-other-user-profiles.md). This decision does not implement that route or any other user page. Other user Calendar access is not decided here.

Keep social routes such as Feed and Live outside `/my/`. The `/my/` prefix describes the current user's productivity workspace, not a permission rule.

## Rationale

This is a small route change in an existing React Router app, and the scope calls for a consistent personal URL structure. Feed and Live are top level social routes, while personal pages use `/my/`. The shared drawer remains the task management experience; redirecting old task URLs to Feed with one time navigation state keeps bookmarks useful without a separate Tasks page or data migration.

The Timer page has its own personal URL while `/` serves as Feed and `/live` serves the Live browser. Redirecting `/timer` preserves old links while making `/my/timer` canonical. The separate other user profile contract keeps this URL decision focused on personal routes and avoids implying that local Profile or Calendar data is available to other users.

## Feature design

**Data model sketch**:

None. This change only changes client side routes and navigation links. It adds no user record, persistence, or data migration.

**API surface**:

There are no HTTP endpoints. The existing React Router configuration resolves these client side paths within the default app layout.

| Path                     | Result                                                                                                  |
| ------------------------ | ------------------------------------------------------------------------------------------------------- |
| `/my`                    | Client side React Router redirect to `/my/profile` with history replacement                             |
| `/my/profile`            | Render the existing Profile page                                                                        |
| `/my/journal`            | Render the existing Journal page                                                                        |
| `/my/timer`              | Render the existing Timer page                                                                          |
| `/my/brain-dump`         | Render the existing Brain dump page                                                                     |
| `/my/calendar`           | Render the existing Calendar page                                                                       |
| `/`                      | Render the Feed home page                                                                               |
| `/live`                  | Render the Live browser                                                                                 |
| `/live/:id`              | Render a Live session page                                                                              |
| `/timer`                 | Client side React Router redirect to `/my/timer` with history replacement                               |
| `/profile`               | Client side React Router redirect to `/my/profile` with history replacement                             |
| `/journal`               | Client side React Router redirect to `/my/journal` with history replacement                             |
| `/calendar`              | Client side React Router redirect to `/my/calendar` with history replacement                            |
| `/tasks` and `/my/tasks` | Client side React Router redirect to `/` with history replacement and `openTaskDrawer` navigation state |
| Unknown `/my/` child     | Render the existing not found page                                                                      |

**Value sourcing**:

| Action                                 | Value produced or displayed                      | Source                                                                                         |
| -------------------------------------- | ------------------------------------------------ | ---------------------------------------------------------------------------------------------- |
| Render an app route                    | Page component for the path                      | Existing component and path mapping in `web/src/app/router.tsx`, including Feed and Live pages |
| Redirect an old path                   | Destination path                                 | Fixed path mapping in the router, as listed above                                              |
| Resolve `/my`                          | Default destination `/my/profile`                | This decision                                                                                  |
| Open the task drawer from a legacy URL | `/` destination and `openTaskDrawer` state       | Fixed redirect in `web/src/app/router.tsx`, consumed once by `web/src/app/layout/Default.tsx`  |
| Render desktop and mobile links        | Seven configured labels, order, and destinations | Shared `defaultLinks` in `web/src/features/ui/navigation/Sidebar/Default/constants/links.tsx`  |
| Render an unknown personal path        | Not found page                                   | Existing router error handling and `web/src/app/routes/404.tsx`                                |

**Key invariants**:

- `/my/` identifies the current user's productivity workspace. It does not make its pages public or enforce access control.
- Profile, Journal, Brain dump, Calendar, and Timer use the canonical paths in the route table.
- Old personal paths redirect rather than remain as page aliases. Redirects replace the current history entry.
- Tasks are managed in the shared drawer. The `/tasks` and `/my/tasks` compatibility redirects open it over Feed, and the default layout consumes and clears the redirect state.
- `/my` redirects to `/my/profile`; it is not a new overview page.
- `/` is the Feed home page, and `/live` and `/live/:id` are the Live browser and session routes. Timer is at `/my/timer`, with `/timer` retained as a replacement redirect. Authentication and settings routes are outside this change.
- Other user profiles use `/u/:username/profile` and the signed in demo identity contract in [web spec 0027](0027-other-user-profiles.md). This personal URL change does not implement that route or add other user Calendar access.
- Desktop and mobile navigation use the seven links in AC-4 from the shared ordered `defaultLinks` list. Tasks is not a navigation link.

**Security model**:

No authentication or authorization behavior changes. The `/my/` prefix is organizational and does not protect data. The current pages keep their existing access behavior. Other user profiles are governed by [web spec 0027](0027-other-user-profiles.md) and are outside this feature. Other user Calendar access remains deferred until its identity and visibility rules are designed.

**Critical test scenarios** (each maps to an acceptance criterion in Requirements):

- Open each canonical `/my/` page path, including `/my/timer`, and confirm it renders under the default layout; verify **AC-1** and **AC-8**.
- Open `/timer` and confirm it redirects to `/my/timer` with history replacement; verify **AC-2** and **AC-5**.
- Open `/profile`, `/journal`, and `/calendar` and confirm each redirects to its canonical path, replacing the current history entry; verify **AC-2**.
- Open `/tasks` and `/my/tasks` and confirm each redirects to Feed at `/`, opens the shared drawer, and consumes its navigation state; verify **AC-2** and **AC-5**.
- Open `/my` and confirm it redirects to `/my/profile` without rendering an overview page; verify **AC-3**.
- Confirm desktop and mobile navigation render the shared link definitions, including Timer at `/my/timer`, with no Tasks link; verify **AC-4**.
- Confirm `/` renders Feed, `/live` renders the Live browser, and `/live/:id` renders a session page; verify **AC-5**.
- Confirm authentication and settings routes still resolve; verify **AC-6**.
- Visit an unknown `/my/` child and confirm the existing not found page appears; verify **AC-7**.
- Directly open and refresh each canonical path and confirm its page renders; verify **AC-8**.
- Confirm this change adds no other user profile route or public data access; the separate profile contract is in [web spec 0027](0027-other-user-profiles.md). Verify **AC-9**.

## Build plan

Follow the Skateboard approach by first making the personal routes, including Timer and compatibility redirects, usable, then point the shared navigation at the canonical paths.

1. [x] Add the `/my/` routes for the four original personal pages, the `/my` redirect, the old personal path redirects, and the task URL redirects that open the shared drawer over Feed. Cover route resolution, history replacement, Feed and Live route separation, direct access, and not found behavior. Satisfies **AC-1**, **AC-2**, **AC-3**, **AC-5**, **AC-6**, **AC-7**, **AC-8**, and **AC-9**.
2. [x] Update the shared desktop and mobile navigation to the seven routes in AC-4, including Timer, Feed, and Live, with no Tasks link, then update the focused navigation tests. Satisfies **AC-4**.
3. [x] Add the Timer page at `/my/timer`, redirect `/timer` there with history replacement, and cover both routes in focused tests. Satisfies **AC-1**, **AC-2**, **AC-5**, and **AC-8**.

## Consequences

**Positive**:

- Personal productivity pages have a consistent URL group, separate from the top level Feed and Live routes.
- Old manually entered paths continue to reach the right page.
- Personal routes remain distinct from social routes without implying public access to personal data.

**Negative / tradeoffs**:

- The `/my/` prefix applies to private pages as well as pages that may later have public counterparts, so the prefix alone cannot communicate visibility.
- Other user Calendar access still needs separate identity, privacy, and authorization decisions; other user Profile access is defined in web spec 0027.

**Neutral**:

- No stored data, API, third party service, or environment configuration changes.
- The existing route tests and shared navigation tests need updated expectations.

## Follow-up

- [ ] Design identity and visibility before adding other user Calendar routes; other user Profile access is defined in [web spec 0027](0027-other-user-profiles.md).
- [ ] Revisit the `/` home route if future social sections need a different entry point.

## Later decision

[Web spec 0028](0028-dashboard-and-account-profiles/index.md) supersedes the `/my` redirect and Profile destination assumptions: `/my` now resolves to `/my/dashboard`, `/profile` aliases `/my/profile`, and the account Profile is distinct from the Dashboard. It also directs the Settings empty path to Themes so it cannot reuse the account Profile editor. Other personal-page paths and their existing behavior remain unchanged; this spec's original route rationale is preserved above.

[Web spec 0029](0029-sidebar-navigation-sections.md) is authoritative for current navigation labels, section headings, link assignments, and grouped order, replacing AC-4's flat list and order. The route contracts in this spec and its later decision notes continue to define personal destinations and behavior; grouping does not change those canonical paths.
