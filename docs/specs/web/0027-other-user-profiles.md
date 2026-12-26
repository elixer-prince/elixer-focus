# 0027. Other user profiles

**Date**: 2026-12-24
**Status**: Accepted

## Summary

Post author avatars lead to a profile at `/u/:username/profile`. Each demo author has one catalog record for their identity and presence, and the page shows only those details. Signed out visitors sign in and return to the requested profile, while `/my/profile` remains the current user's editable page.

## Context

The feed uses demo authors such as `alice`, but its post model currently stores an author string and presence value separately. Avatar URLs are mapped in `DemoProfileAvatar`, and there is no shared identity catalog or other user profile route. The current profile store belongs to the browser user and the personal profile page includes local productivity information.

The app already has a login route that can return to an internal requested path, and its route error behavior includes a not found page. The profile contract needs to fit the demo feed without implying that real account profile data or the current user's private productivity data is available to other users.

## Requirements

**User stories**:

- As a signed in viewer, I want to open a post author's profile from their avatar so I can see who they are.
- As a profile owner, I want my other user profile to show my identity and presence without exposing my personal productivity data.

**Acceptance criteria** (the contract, each criterion is independently checkable):

- **AC-1**: A signed in visitor opening `/u/:username/profile` sees the matching demo profile's avatar, display name, bio, and presence in a read only page. The page does not show productivity stats, activity, or theme data.
- **AC-2**: Each feed post identifies its author with a stable key that resolves through the demo profile catalog. The catalog is the source of the author's display name, bio, avatar, and presence, rather than a display label or post-specific copy of those values.
- **AC-3**: A post author's avatar is a link to that author's `/u/:username/profile` route and shows a pointer cursor on hover. Activating it opens the matching profile.
- **AC-4**: A signed out visitor opening an other user profile route is sent to `/auth/login`, and a successful sign in returns them to the requested profile.
- **AC-5**: An unknown username uses the existing not found behavior and never resolves to a different demo profile.
- **AC-6**: `/my/profile` remains the current user's personal, editable profile and is not replaced by or treated as an other user profile.

## Options considered

### Option 1: Use a root username route

Place profiles at `/:username/profile` and resolve them from demo identities.

**Pros**:
- The URL is shorter and easy to read.

**Cons**:
- Every username occupies the root route namespace and can conflict with existing or future routes.

### Option 2: Use a namespaced route and demo catalog

Use `/u/:username/profile` and resolve demo authors through one catalog.

**Pros**:
- The route is distinct from personal pages and existing top level routes.
- The catalog fits the current fake feed and provides one source for identity and presence.

**Cons**:
- The catalog is demo data and will need a separate transition when feed authors become real accounts.

### Option 3: Use account IDs and a profile API

Use account identifiers in posts and fetch profile data from a backend API.

**Pros**:
- Account IDs can remain stable when a username changes and can represent real people.

**Cons**:
- The current account and feed models have no public profile contract, so this adds backend fields, an API, and access rules outside this slice.

## Decision

**Chosen option**: Option 2: Use a namespaced route and demo catalog

Use `/u/:username/profile` for other user profiles. Resolve feed authors through a shared demo profile catalog, require a signed in viewer, and show identity and presence only.

## Rationale

The namespaced route leaves `/my/` for the current user's workspace and avoids reserving arbitrary root paths. A catalog fits the feed's existing demo authors and replaces the split identity and avatar mappings without inventing account fields or a profile API. Requiring sign in reuses the app's existing login return behavior, while the read only page avoids treating local profile statistics as shareable data.

## Feature design

**Data model sketch**:

- `DemoProfile` is a frontend catalog entry with a unique, lowercase `username` key, required `displayName`, `bio`, `avatarUrl`, and `presence` using the existing `PresenceStatus` values. These records are demo data, not account records, and are not persisted.
- A feed post stores a required `authorKey` that matches a catalog `username`. It does not own copies of the author's display identity or presence.
- `/my/profile` continues to use the current browser profile store and remains separate from the demo catalog.

**API surface**:

No HTTP API is added. React Router resolves the client side route:

| Path | Key input | Result | Auth | Key errors |
|---|---|---|---|---|
| `/u/:username/profile` | `username` path parameter | Read only demo identity and presence | Signed in viewer | Signed out visitor goes to login; unknown username uses the existing not found route |

**Value sourcing**:

| Action | Value produced / displayed | Source |
|---|---|---|
| Check profile access | Signed in viewer state | Existing `useAuth` auth context |
| Resolve a profile | Canonical username key | `:username` route parameter normalized to lowercase, matched against the demo profile catalog |
| Render profile identity | Display name, bio, avatar URL, and presence | Matching `DemoProfile` catalog entry |
| Render a feed author | Author display name and presence | Feed post `authorKey` matched to the catalog |
| Navigate from a post | `/u/:username/profile` destination | Feed post `authorKey` matched to the catalog entry's username |
| Return after sign in | Requested internal profile path | Current router location saved as login state and restored by the existing `getAuthReturnTo` login contract |
| Render an unknown profile | Not found page | No matching catalog entry and the existing router not found behavior |
| Render the current user's profile | Editable personal identity and productivity information | Existing `/my/profile` route and profile store |

**Key invariants**:

- Every feed author key resolves to at most one demo profile; profile links use that catalog key, not a display name.
- The profile page is read only and displays no local sessions, tasks, distraction data, activity, or theme.
- The other user profile route does not read identity or productivity data from the current user's profile store.
- A missing profile never falls back to another person's identity.
- `/my/profile` retains its existing personal and editable behavior.

**Security model**:

Only signed in viewers can read the other user profile route. Signed out visitors are redirected to `/auth/login` with the requested internal route preserved for return after sign in. The catalog contains demo identity data only; this spec adds no real account profile API, friends restriction, or visibility controls for personal productivity data.

**Critical test scenarios** (each maps to an acceptance criterion in Requirements):

- Open a known demo profile while signed in and confirm it shows catalog identity and presence only, verifies **AC-1**, **AC-2**, and **AC-6**.
- Activate a post author's avatar and confirm it links to the catalog author's profile and uses a pointer cursor on hover, verifies **AC-2** and **AC-3**.
- Open a profile route while signed out, sign in, and confirm the requested profile opens, verifies **AC-4**.
- Open a profile route for an unknown username and confirm the existing not found page appears without another author's data, verifies **AC-5**.

## Build plan

Follow the Skateboard approach by first making the signed in profile route a complete, read only view, then connecting feed author avatars to it.

1. Add the demo profile catalog and the signed in `/u/:username/profile` route, including identity lookup, presence display, login return, not found behavior, and separation from `/my/profile`. Satisfies **AC-1**, **AC-2**, **AC-4**, **AC-5**, and **AC-6**.
2. Change feed author identity to reference the catalog key and make the post avatar link to that author's profile with a pointer cursor. Satisfies **AC-2** and **AC-3**.

## Consequences

**Positive**:

- Feed authors have a stable identity source shared by posts, avatars, and profile pages.
- The profile route is distinct from the current user's editable profile and does not expose local productivity data.
- Signed out access and unknown identities have explicit outcomes.

**Negative / tradeoffs**:

- Demo profile details are frontend catalog data and do not represent real account profiles.
- The catalog must be replaced or adapted when feed authors come from real accounts.

**Neutral**:

- No backend endpoint, account schema change, persistence, or environment configuration is added.

## Follow-up

- [ ] Revisit the demo catalog identity source when feed authors are backed by real accounts.

## Later decision

[Web spec 0028](0028-dashboard-and-account-profiles/index.md) extends this demo-only identity contract with account-backed public profiles resolved at `/u/:username/profile`. Known demo identities and their read-only behavior remain valid; their usernames are reserved from account profile creation, account profiles use a narrow identity-only DTO, and unknown handles still return not found. The original demo-catalog rationale above remains the history of the first implementation.