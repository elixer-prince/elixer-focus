# 0028. Dashboard and account profiles

**Date**: 2026-12-25
**Status**: In Progress

## Summary

Split the current personal Profile page into a personal Dashboard and an account-backed Profile. The Dashboard is an interim real-life character overview: it presents what the user has actually tracked as current evidence alongside a qualitative, user-authored goal persona. It does not claim that existing activity is a psychological assessment or that future life-stat formulas are already available.

## Dashboard: interim character overview

### Requirements

- The Dashboard presents factual activity evidence from existing local stores, including focus-session totals and streaks, completed-task totals, recent activity, and distraction summaries.
- It links into existing tracking areas such as Focus sessions, tasks, calendar, journal, and distraction tracking. A linked area does not imply that the Dashboard derives a new metric from that feature.
- The Dashboard supports a user-authored goal persona made up of qualitative beliefs, skills, or characteristics the user wants to develop.
- Goal-persona data is separate from calculated activity evidence and follows the existing persisted Zustand pattern for this MVP.
- Current evidence and the goal persona are presented as distinct kinds of information. Activity summaries may provide context for the user but do not infer their beliefs, skills, or character traits.
- Existing achievement summaries may remain when they are grounded in explicit activity milestones; they are not character ratings.
- The personal Dashboard does not display the app theme as profile identity information.
- Formula-driven real-life stats, placeholder character bars, and unvalidated inferences are not represented as measured current traits.

### Evidence and value sources

| Dashboard information | Source and interpretation |
|---|---|
| Total focus time and current/highest focus streak | Derived from completed focus sessions in the session-history store using the existing profile calculations. These are activity records, not measures of a person's energy, discipline, or worth. |
| Completed-task count | Derived from completed tasks in the task store; it reports tracked completions, not a general productivity score. |
| Recent activity | Existing completed-session and completed-task records, plus tracked idle intervals and their distraction logs, ordered by their recorded timestamps. |
| Distraction summary | Existing tracked intervals and user-entered distraction logs. Reason counts and associated durations describe recorded intervals only; overlapping reasons may represent the same interval. |
| Goal persona | Qualitative beliefs, skills, and characteristics authored by the user. It is an aspiration, not a system-generated current-state score. |
| Links to tracking areas | Existing task, timer, calendar, journal, and distraction-tracking routes; these are navigation, not new derived evidence. |

### Interim character model

The first version uses two deliberately separate parts:

1. **Current evidence**: factual summaries of activity the user has tracked in the app. It can include focus sessions, task completions, and distraction records, but it does not assert a complete picture of the user's real-life character.
2. **Goal persona**: a qualitative description written by the user of beliefs, skills, or characteristics they want to embody. The MVP does not assign numeric levels, weights, progress percentages, or automated trait judgments to this persona.

The Dashboard must not present the existing Focus, Discipline, or Creativity placeholder bars as real measurements. Formula-driven measures for real-life energy, sleep, nutrition, habits, physical strength, population averages, records, or lifespan are future work requiring separate data and product decisions. Their absence is intentional and must not be framed as a promised calculation in this MVP.

### Acceptance criteria

- **AC-1**: Dashboard activity totals and streaks are derived from existing session-history and task records, not hardcoded values or inferred personality traits.
- **AC-2**: Recent activity and distraction summaries use existing tracked session, task, interval, and user-entered reason data; they do not imply that incomplete tracking describes all of the user's life.
- **AC-3**: The user can define qualitative goal-persona content in their own words, and that data remains separate from derived activity evidence.
- **AC-4**: The Dashboard distinguishes factual current evidence from the aspirational goal persona and does not calculate trait scores or claim the persona is a current-state assessment.
- **AC-5**: The Dashboard links to the existing tracking areas without inventing new summaries for unmodeled areas.
- **AC-6**: Placeholder character bars are not presented as measured traits; deferred life-stat calculations are clearly outside the MVP.

## Account-backed Profile and preview

### Requirements

- The signed-in user edits account-owned identity at `/my/profile`; the page is separate from the personal Dashboard.
- Each account has at most one profile record, keyed by its owning user. The profile record owns a unique username, display name, and bio; authentication data remains on the account record.
- A user chooses a username during initial profile setup. Usernames are lowercase, case-insensitive unique handles, 3–30 characters from `a-z`, `0-9`, and `_`. A handle cannot collide with another account or a reserved demo-profile username.
- A signed-in viewer can open `/u/:username/profile` as a read-only identity view. If the viewer owns that account profile, the same view includes an owner-only link to `/my/profile`.
- Account-backed public profile data is limited to username, display name, and bio. The view uses the existing default avatar; avatar upload is deferred. Demo profiles retain their catalog-provided avatar and presence.
- Public-profile reads do not expose email, account IDs, email-verification state, tokens, account status, productivity data, theme, or other local personal data. The profile API uses a dedicated public DTO and does not reuse the account response.
- Access to the owner editor and username profile route requires sign-in. A signed-out visitor returns to the originally requested internal URL after sign-in, following the existing auth return behavior.
- On first profile setup, the user may explicitly preview and import their existing local `profile-storage` display name and bio. Import is opt-in, only available before an account profile exists, and never silently replaces account-owned values; skipping or importing does not erase the local store.

### API surface

All endpoints use the existing API response envelope and authenticated account context. The owner endpoints operate only on the current account's profile record; the username endpoint returns the public DTO only.

| Method and path | Access | Contract |
|---|---|---|
| `GET /api/me/profile` | Signed in | Read the current account's profile fields for the editor; an account without a profile receives an empty setup state. |
| `PUT /api/me/profile` | Signed in | Create or update the current account's profile with a validated username, display name, and bio. Enforce one profile per account and username uniqueness. |
| `GET /api/profiles/{username}` | Signed in | Resolve an account profile by its normalized username and return only username, display name, and bio. An unknown username returns not found. |

The existing account endpoint remains responsible for authentication/account data. It is not used as the public profile response, even for an owner viewing their own preview.

### Demo-profile coexistence

The existing demo catalog remains the source for known demo identities and their presence. Its usernames are reserved from account-profile registration. The `/u/:username/profile` resolver checks a reserved demo handle against the demo catalog; other handles resolve through the account-profile API. An unknown handle remains not found, and resolution never substitutes the signed-in user's profile or another identity. Demo profiles stay visible under their current signed-in, read-only contract during this transition.

### Acceptance criteria

- **AC-7**: The owner editor reads and writes only the signed-in account's one-to-one profile record; the account's authentication name and email are not overwritten by profile edits.
- **AC-8**: Username validation normalizes case, rejects invalid or duplicate handles, and prevents account handles from colliding with reserved demo usernames.
- **AC-9**: The public profile response contains only username, display name, and bio; the rendered account profile uses the default avatar and exposes no email, account metadata, theme, productivity, or local data.
- **AC-10**: The profile owner sees the same read-only `/u/:username/profile` preview as other signed-in viewers plus a link to `/my/profile`; another signed-in viewer has no edit control.
- **AC-11**: Importing legacy `profile-storage` values requires explicit user confirmation, copies only display name and bio before the first account profile is saved, and never silently overwrites an existing account profile.
- **AC-12**: Known demo usernames still resolve to their demo identities; unknown usernames remain not found without cross-user fallback.

## Route and navigation contract

### Route matrix

| Path | Result | Access and transition |
|---|---|---|
| `/my` | Redirect to `/my/dashboard` | Replace history; the Dashboard retains the existing local personal-page access behavior. |
| `/my/dashboard` | Personal Dashboard | Canonical Dashboard path; no account-profile auth gate is added. |
| `/my/profile` | Account-backed owner Profile editor | Signed in only; signed-out visitors go to login and return to this requested path. |
| `/profile` | Redirect to `/my/profile` | Replace history; the destination applies the Profile editor's auth gate and return-to behavior. |
| `/u/:username/profile` | Read-only account or known demo profile | Signed in only; owner sees the same preview with an edit link to `/my/profile`. Unknown handles remain not found. |
| `/settings` | Redirect to `/settings/themes` | Replace history; Settings remains separate from Dashboard and Profile. |
| `/my/journal`, `/my/brain-dump`, `/my/calendar`, `/my/timer` | Existing personal pages | Keep their canonical paths and behavior unchanged. |
| `/settings/themes`, `/settings/timer`, `/settings/calendar`, `/settings/time-format` | Existing Settings pages | Keep their paths and behavior unchanged. |

`/my` is a redirect, not a separate overview page. `/profile` remains a compatibility alias for the editable account Profile, not the Dashboard. The `/settings` default does not render the Dashboard or reuse the account Profile editor.

### Shared navigation

Desktop and mobile navigation continue to consume the shared ordered link definitions. The personal link currently labeled Profile becomes Dashboard at `/my/dashboard` in the same position. Append Profile at `/my/profile` as the final main-navigation item, and render that item only when signed in in both desktop and mobile navigation. The Dashboard link remains available regardless of sign-in state. Keep the remaining link order and destinations unchanged; Settings navigation remains separate.

### Authentication and history behavior

The account Profile editor and `/u/:username/profile` retain the existing sign-in redirect and internal return-to behavior. After sign-in, the user returns to the canonical requested Profile URL. The Dashboard and unrelated Settings routes do not inherit the Profile editor's auth gate. All legacy redirects use history replacement so the old path does not remain as a back-button destination.

### Acceptance criteria

- **AC-13**: `/my` replaces the current history entry with `/my/dashboard`; `/my/dashboard` directly renders the Dashboard.
- **AC-14**: `/profile` replaces the current history entry with `/my/profile`, which renders the account Profile editor for a signed-in user.
- **AC-15**: Main navigation shows Dashboard in the former Profile position and appends Profile last only for signed-in users; desktop and mobile use the same order and visibility rule.
- **AC-16**: Direct access to `/my/profile` and `/u/:username/profile` while signed out returns to login and then returns to the requested canonical Profile URL.
- **AC-17**: `/settings` replaces the current history entry with `/settings/themes`; the Settings empty path never renders the Dashboard or account Profile editor.
- **AC-18**: Existing personal and Settings subroutes retain their current destinations, and unknown `/my/` children retain the existing not-found behavior.

## Current implementation baseline

- The current personal Profile page combines real session/task summaries, recent activity, distraction records, placeholder character bars, badges, local display name/bio, and the active theme.
- The local profile store owns only display name and bio. Activity evidence is derived from existing session-history, task, tracked-interval, and distraction-log stores.
- `/u/:username/profile` currently resolves signed-in demo identities from a client catalog; the auth API does not provide an account profile contract.
- The shared main-navigation link list feeds desktop and mobile layouts. The current `/settings` index also reuses the personal Profile route and must be separated during the route split.

## Architecture

```mermaid
graph LR
A[Session, task, interval, and distraction stores] --> B[Dashboard evidence]
C[Local user-authored goal persona] --> B
D[Shared navigation] --> E[/my/dashboard]
D --> F[/my/profile]
F --> G[Owner profile API]
G --> H[One-to-one account profile record]
H --> I[Username profile resolver]
J[Reserved demo profile catalog] --> I
I --> K[/u/:username/profile]
L[AuthContext] --> F
L --> K
```

## Risks and mitigations

- **Demo/account username collision:** reserve known demo handles from account username registration, resolve those keys only through the demo catalog, and return not found for every unresolved handle.
- **Private account data leakage:** use a dedicated public-profile DTO containing only username, display name, and bio; never reuse the authentication account response or productivity stores.
- **Legacy local identity overwrite:** offer an explicit preview-and-import action only before the first account profile save; never silently upload or replace existing account-owned fields.
- **Dashboard overclaiming:** label totals as tracked activity and keep the user-authored goal persona separate; defer unsupported trait, energy, strength, benchmark, and lifespan calculations.
- **Route component reuse:** give `/settings` its own redirect to the existing Themes page so the account editor and Dashboard are never rendered as a Settings fallback.

## Related decisions

- Extends [web spec 0004](../0004-profile-page/index.md): activity calculations remain useful evidence, while the page split, account identity source, theme placement, and placeholder-character presentation change.
- Supersedes the Profile and `/my` destination assumptions in [web spec 0012](../0012-personal-url-structure.md); other personal-page URLs remain unchanged.
- Extends [web spec 0027](../0027-other-user-profiles.md): known demo identities remain supported, and the same signed-in read-only route can resolve account-backed public identity fields.

See [rationale.md](rationale.md) for the selected options and [verify.md](verify.md) for acceptance scenarios.
