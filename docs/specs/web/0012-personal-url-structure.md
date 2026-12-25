# 0012. Personal URL structure

**Date**: 2026-11-26
**Status**: Accepted

## Summary

Keep the current user's Profile, Journal, Brain dump, and Calendar pages under `/my/`, with `/` as the timer dashboard. Tasks remain available through the shared drawer opened from Home. Former task URLs redirect to Home and open the drawer, so old bookmarks keep working without a separate Tasks page.

## Context

The web app uses React Router under a shared default layout. Profile, Journal, and Calendar use personal routes, and Brain dump lives at `/my/brain-dump`. Task management is provided by a shared drawer that can open from Home. Desktop and mobile navigation share one ordered list of page links.

The web scope calls for a consistent personal route group and defined behavior for existing URLs. The app is in alpha, and the timer remains the Home page. Future social sections such as Feed, Reels, and Discover are planned, but user identity and public page access are not part of this route change.

## Requirements

**User stories**:

- As a user, I want my personal pages under a predictable `/my/` route group so I can distinguish them from future social sections.
- As a user, I want old page and task URLs to continue taking me to the right page or task drawer.
- As a user, I want to manage tasks from Home without a separate Tasks page.

**Acceptance criteria** (the contract, each criterion is IDed and independently checkable):

- **AC-1**: The default app layout renders Profile, Journal, Brain dump, and Calendar at `/my/profile`, `/my/journal`, `/my/brain-dump`, and `/my/calendar`. Home provides access to task management through the shared drawer, not a separate Tasks page.
- **AC-2**: Visiting `/profile`, `/journal`, or `/calendar` redirects to the matching canonical `/my/` path and replaces the current history entry. Visiting `/tasks` or `/my/tasks` redirects to `/`, replaces the current history entry, and opens the shared task drawer.
- **AC-3**: Visiting `/my` triggers a client side React Router redirect to `/my/profile` and replaces the current history entry. No new overview page is added.
- **AC-4**: Desktop and mobile navigation use the labels and order Home, Journal, Brain dump, Calendar, Profile, linking to `/`, `/my/journal`, `/my/brain-dump`, `/my/calendar`, and `/my/profile`. Tasks is not a navigation link.
- **AC-5**: The timer dashboard remains at `/`, and its Tasks button opens the shared task drawer.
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

Use `/my/` for Profile, Journal, Brain dump, and Calendar. Keep task management in the shared drawer opened from Home, and redirect both former task URLs to Home with the drawer open.

**Pros**:

- Personal pages have one canonical path, and old URLs still lead users to their content or tasks.
- The existing shared drawer remains the single task management experience, with no data migration or new service.

**Cons**:

- Redirects add route configuration and need coverage in route tests. The task redirects also pass one time navigation state to Home.
- This establishes a personal route convention before future user identity and public page rules are built.

## Decision

**Chosen option**: Option 3: Keep personal pages under `/my/` and tasks in the shared drawer

Use `/my/` for the current user's Profile, Journal, Brain dump, and Calendar pages. Redirect old paths for those pages with history replacement. Keep `/` as the timer dashboard and keep task management in the shared drawer opened from Home. Redirect `/tasks` and `/my/tasks` to `/` with history replacement and state that opens the drawer. Other user profiles use `/u/:username/profile` under the separate contract in [web spec 0027](0027-other-user-profiles.md). This decision does not implement that route or any other user page. Other user Calendar access is not decided here.

Keep future social sections such as Feed, Reels, and Discover as their own top level routes. The `/my/` prefix describes the current user's productivity workspace, not a permission rule.

## Rationale

This is a small route change in an existing React Router app, and the scope calls for a consistent personal URL structure. The shared drawer is already the task management experience, and Home can open it directly. Redirecting old task URLs to Home with one time navigation state keeps bookmarks useful without bringing back a separate page or adding data migration.

Keeping `/` as the timer dashboard preserves the current entry point while social sections are not yet available. The separate other user profile contract keeps this URL decision focused on personal routes and avoids implying that local Profile or Calendar data is available to other users.

## Feature design

**Data model sketch**:

None. This change only changes client side routes and navigation links. It adds no user record, persistence, or data migration.

**API surface**:

There are no HTTP endpoints. The existing React Router configuration resolves these client side paths within the default app layout.

| Path | Result |
|---|---|
| `/my` | Client side React Router redirect to `/my/profile` with history replacement |
| `/my/profile` | Render the existing Profile page |
| `/my/journal` | Render the existing Journal page |
| `/my/brain-dump` | Render the existing Brain dump page |
| `/my/calendar` | Render the existing Calendar page |
| `/profile` | Client side React Router redirect to `/my/profile` with history replacement |
| `/journal` | Client side React Router redirect to `/my/journal` with history replacement |
| `/calendar` | Client side React Router redirect to `/my/calendar` with history replacement |
| `/tasks` and `/my/tasks` | Client side React Router redirect to `/` with history replacement and `openTaskDrawer` navigation state |
| Unknown `/my/` child | Render the existing not found page |

**Value sourcing**:

| Action | Value produced or displayed | Source |
|---|---|---|
| Render a personal page | Page component | Existing route component mapped to the canonical path in `web/src/app/router.tsx` |
| Redirect an old path | Destination path | Fixed path mapping in the router, as listed above |
| Resolve `/my` | Default destination `/my/profile` | This decision |
| Open the task drawer from a legacy URL | `/` destination and `openTaskDrawer` state | Fixed redirect in `web/src/app/router.tsx`, consumed once by `web/src/app/layout/Default.tsx` |
| Open the task drawer from Home | Open drawer action | Shared `useOpenTaskDrawer` hook used by `web/src/app/routes/(root)/Index.tsx` |
| Render desktop and mobile links | Labels, order, and canonical destinations | Shared `defaultLinks` in `web/src/features/ui/navigation/Sidebar/Default/constants/links.tsx` |
| Render an unknown personal path | Not found page | Existing router error handling and `web/src/app/routes/404.tsx` |

**Key invariants**:

- `/my/` identifies the current user's productivity workspace. It does not make its pages public or enforce access control.
- Profile, Journal, Brain dump, and Calendar use the canonical paths in the route table.
- Old personal paths redirect rather than remain as page aliases. Redirects replace the current history entry.
- Tasks are managed in the shared drawer, opened from Home or by the `/tasks` and `/my/tasks` compatibility redirects. The default layout consumes and clears the redirect state.
- `/my` redirects to `/my/profile`; it is not a new overview page.
- `/` remains the timer dashboard. Authentication and settings routes are outside this change.
- Other user profiles use `/u/:username/profile` and the signed in demo identity contract in [web spec 0027](0027-other-user-profiles.md). This personal URL change does not implement that route or add other user Calendar access.
- Navigation keeps the labels and order Home, Journal, Brain dump, Calendar, Profile on desktop and mobile, using the shared link list. Tasks is not a navigation link.

**Security model**:

No authentication or authorization behavior changes. The `/my/` prefix is organizational and does not protect data. The current pages keep their existing access behavior. Other user profiles are governed by [web spec 0027](0027-other-user-profiles.md) and are outside this feature. Other user Calendar access remains deferred until its identity and visibility rules are designed.

**Critical test scenarios** (each maps to an acceptance criterion in Requirements):

- Open each canonical `/my/` page path and confirm it renders under the default layout; verify **AC-1** and **AC-8**.
- Open `/profile`, `/journal`, and `/calendar` and confirm each redirects to its canonical path, replacing the current history entry; verify **AC-2**.
- Open `/tasks` and `/my/tasks` and confirm each redirects to `/`, opens the shared drawer, and consumes its navigation state; verify **AC-2**.
- Open `/my` and confirm it redirects to `/my/profile` without rendering an overview page; verify **AC-3**.
- Compare desktop and mobile navigation labels, order, and destinations, with no Tasks link; verify **AC-4**.
- Confirm `/` renders the timer dashboard and its Tasks button opens the shared drawer; verify **AC-5**.
- Confirm authentication and settings routes still resolve; verify **AC-6**.
- Visit an unknown `/my/` child and confirm the existing not found page appears; verify **AC-7**.
- Directly open and refresh each canonical path and confirm its page renders; verify **AC-8**.
- Confirm this change adds no other user profile route or public data access; the separate profile contract is in [web spec 0027](0027-other-user-profiles.md). Verify **AC-9**.

## Build plan

Follow the Skateboard approach by first making the personal routes and task compatibility redirects usable, then point the shared navigation at the canonical paths.

1. [x] Add the `/my/` routes for the four personal pages, the `/my` redirect, the old personal path redirects, and the task URL redirects that open the shared drawer. Cover route resolution, history replacement, Home task access, existing route groups, direct access, and not found behavior. Satisfies **AC-1**, **AC-2**, **AC-3**, **AC-5**, **AC-6**, **AC-7**, **AC-8**, and **AC-9**.
2. [x] Update the shared desktop and mobile navigation to the canonical personal paths, with no Tasks link, then update the focused navigation tests. Satisfies **AC-4**.

## Consequences

**Positive**:

- Personal productivity pages have a consistent URL group.
- Old manually entered paths continue to reach the right page.
- The URL structure leaves room for future social routes without adding public access prematurely.

**Negative / tradeoffs**:

- The `/my/` prefix applies to private pages as well as pages that may later have public counterparts, so the prefix alone cannot communicate visibility.
- Other user Calendar access still needs separate identity, privacy, and authorization decisions; other user Profile access is defined in web spec 0027.

**Neutral**:

- No stored data, API, third party service, or environment configuration changes.
- The existing route tests and shared navigation tests need updated expectations.

## Follow-up

- [ ] Design identity and visibility before adding other user Calendar routes; other user Profile access is defined in [web spec 0027](0027-other-user-profiles.md).
- [ ] Revisit the `/` home route after Feed, Discover, or other social sections are available.