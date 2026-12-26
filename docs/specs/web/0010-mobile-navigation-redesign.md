# 0010. Mobile navigation redesign

**Date**: 2026-11-26
**Status**: Superseded

This specification records the former main app mobile drawer design. That drawer is no longer part of the current app shell. The Settings mobile drawer has its own current contract in [spec 0011](0011-settings-page-redesign.md).

## Summary

The former main app mobile menu used a partial side drawer that slid over the page rather than expanding across the whole screen. This specification preserves that historical design decision, not a current app shell requirement.

## Context

At the time of this decision, the web app had a fixed top bar and a separate desktop sidebar. On mobile, opening the hamburger expanded the navigation to the full screen, hiding the page underneath. This made it hard to keep your place while choosing another page.

The mobile page links were brought into line with desktop navigation in spec 0009, and spec 0012 later set the canonical personal URLs. This feature is scoped separately as web scope feature 48. It changes the mobile navigation presentation only; route definitions and shared link destinations follow those specs. The link order, desktop sidebar, settings link, and music player are outside this change.

## Requirements

**User stories**:

- As a mobile user, I want to see part of my current page while navigation is open so I can keep my place.
- As a user, I want the same pages in the same order on mobile and desktop so navigation stays familiar.

**Acceptance criteria** (the contract, each criterion is IDed and independently checkable):

- **AC-1**: On mobile, the hamburger opens a fixed side drawer that slides in from the left over part of the page. The drawer is out of the document flow, the page layout does not shift, and the drawer does not cover the full screen. A backdrop dims and blocks the page area outside the drawer.
- **AC-2**: The top bar remains `5rem` tall while the drawer is open. The drawer begins below the top bar, extends to the bottom of the viewport, and uses a responsive width of `min(18rem, 68vw)`, leaving part of the page visible beside it. Page scrolling is locked while the drawer is open, and prior overflow styles are restored when it closes or the viewport reaches the desktop breakpoint.
- **AC-3**: The drawer shows the same links, labels, destinations, and order as desktop navigation: Timer (`/my/timer`), Feed (`/`), Live (`/live`), Journal (`/my/journal`), Brain dump (`/my/brain-dump`), Calendar (`/my/calendar`), and Profile (`/my/profile`). The active page is visibly identified. Selecting a link navigates to its route and closes the drawer.
- **AC-4**: The hamburger exposes its expanded state and the drawer it controls to assistive technology. Escape and a click outside close the drawer, with focus returned to the hamburger when Escape closes it. Keyboard users can reach and activate every link, focus is visible, and the drawer motion is reduced or removed when the user requests reduced motion.
- **AC-5**: The drawer uses the current theme and design system. This presentation change does not add or redefine routes or change the desktop sidebar, settings link, or music player. It uses the canonical page destinations in AC-3 and is not shown at the existing desktop breakpoint.

## Options considered

### Option 1: Keep the full screen expansion

Keep the current mobile menu and its expanded full screen layout.

**Pros**:

- Keeps the current implementation and needs little change.
- Gives the links ample room.

**Cons**:

- Hides the page while navigation is open, which is the problem this feature addresses.

### Option 2: Partial side drawer

Show the links in a fixed width panel that slides in from the left, above the page and below the top bar. A backdrop dims the remaining page area and locks scrolling without changing the page layout.

**Pros**:

- Keeps the current page position and leaves part of the page visible behind a dimming backdrop.
- Reuses the existing page links and open state.
- Provides a clear outside action to close the drawer and prevents background scrolling while it is open.

**Cons**:

- The drawer and backdrop cover or dim page content while open, and the backdrop prevents interaction with that content.
- The drawer width needs to balance readable links with visible page area.

### Option 3: In flow menu

Expand the navigation below the top bar and move the page content down while it is open.

**Pros**:

- Does not cover page content.
- Keeps all links in a familiar vertical list.

**Cons**:

- Changes the page position when opened, contrary to the requested interaction.

## Decision

**Chosen option**: Option 2: Partial side drawer

Use a left side drawer positioned outside normal page flow, with `position: fixed`, a 5rem top offset, and `bottom: 0`. Its width is `min(18rem, 68vw)`, with vertical scrolling if the links do not fit. Show a backdrop below the top bar that dims and blocks the page area outside the drawer, closes the drawer when activated, and locks page scrolling while open. Restore the prior document overflow styles when the drawer closes or the viewport reaches the desktop breakpoint. Do not move the page. Use the existing navigation links, state, and theme system.

**Implementation skills**: `web-design-guidelines` (`vercel-labs/agent-skills`, `.agents/skills/web-design-guidelines/`) · `vercel-react-best-practices` (`vercel-labs/agent-skills`, `.agents/skills/vercel-react-best-practices/`)

## Rationale

The user wants the page to remain visible and in the same position while the menu opens, and confirmed a partial side drawer. An in flow menu would move the page, while the current full screen expansion hides it. The partial drawer keeps page content visible; the backdrop makes the open state clear, provides an outside close action, and prevents background scrolling or interaction without changing layout. The width leaves visible page area while keeping room for link labels.

## Feature design

**Data model sketch**:

There is no new data model. The former drawer used transient local open state in the Zustand store. No saved state, route, or persisted data changes were needed.

**State transitions**:

| Current state | Event                                                      | Result                                                                                                               |
| ------------- | ---------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------- |
| Closed        | Activate hamburger                                         | Drawer slides in and the backdrop appears; page position and top bar height stay unchanged, and scrolling is locked. |
| Open          | Activate hamburger, press Escape, or activate the backdrop | Drawer closes; page position stays unchanged and prior overflow styles are restored.                                 |
| Open          | Activate a page link                                       | The route changes and the drawer closes.                                                                             |

**API surface**:

There are no HTTP endpoints. The navigation uses the existing local state and React Router links.

| Local surface     | Inputs                    | Result                                                | Auth                      | Errors                  |
| ----------------- | ------------------------- | ----------------------------------------------------- | ------------------------- | ----------------------- |
| Toggle navigation | Hamburger activation      | Updates the former drawer's open state                | None                      | None                    |
| Close navigation  | Escape or click outside   | Sets the former drawer's open state to false           | None                      | None                    |
| Open page         | Existing link destination | Navigates to the selected route and closes the drawer | Existing app access rules | Existing route handling |

**Value sourcing**:

| Action                        | Value produced or displayed                              | Source                                                                                                 |
| ----------------------------- | -------------------------------------------------------- | ------------------------------------------------------------------------------------------------------ |
| Render page links             | Link labels, routes, icons, and order                    | `defaultLinks`, shared by desktop and mobile navigation                                                |
| Render open or closed state   | Whether the drawer is shown                              | Former transient mobile navigation state                                                               |
| Keep header height            | Top bar height of `5rem`                                 | Former mobile shell layout                                                                             |
| Dim and close outside content | Backdrop visibility and click action                     | The former shared mobile navigation backdrop                                                          |
| Lock page scrolling           | Body and document overflow while open                    | The former shared mobile navigation backdrop, restoring prior overflow styles on close or desktop change |
| Highlight current page        | Active route                                             | React Router `NavLink` state                                                                           |
| Show the mobile drawer        | Mobile breakpoint                                        | Existing Tailwind `md` breakpoint                                                                      |
| Reduce drawer motion          | Motion preference                                        | Browser `prefers-reduced-motion` setting                                                               |
| Style the drawer              | Theme colors, surface, border, and active link treatment | `docs/design.md` and existing navigation styles                                                        |

**Key invariants**:

- In the former design, opening or closing the drawer never changed the page position or document flow.
- The former top bar stayed `5rem` tall and the drawer stayed below it.
- Mobile and desktop use the same seven links in the same order.
- The drawer remains partial; the backdrop dims and blocks interaction with the page area outside it and locks scrolling while open. The navigation is not a dialog and does not trap focus.
- The hamburger uses `aria-expanded` and `aria-controls`; the drawer is a labelled navigation landmark with semantic links.
- Route definitions and desktop navigation behavior are outside this presentation change. The drawer uses the canonical destinations in AC-3 from the shared `defaultLinks` definition.
- The drawer motion uses transform or opacity, not a transition of all properties, and honors reduced motion.

**Security model**:

This is a presentation change only. It adds no data access, permissions, requests, or authentication behavior.

**Critical test scenarios** (each maps to an acceptance criterion in Requirements):

- Open the drawer at mobile width and confirm it overlays only part of the page, the backdrop dims the remaining area, page position is unchanged, scrolling is locked, and the top bar remains `5rem` tall. Close it and confirm prior overflow styles are restored; verifies **AC-1** and **AC-2**.
- Confirm mobile link labels, routes, and order match `defaultLinks`, active route styling is visible, and selecting a link navigates and closes the drawer; verifies **AC-3**.
- Open and close the drawer using the hamburger, Escape, and an outside click. Confirm the button reports its expanded state and keyboard focus remains visible; verifies **AC-4**.
- Enable reduced motion and confirm the drawer does not slide. Confirm the drawer is hidden at desktop width and the desktop sidebar and other header controls are unchanged; verifies **AC-4** and **AC-5**.

## Build plan

Follow the Skateboard approach by first shipping the smallest usable whole: the partial mobile drawer with backdrop, scroll lock, unchanged routes, and no page shift, then its accessible interaction and responsive behavior.

- [x] Replace the full screen mobile expansion with the partial width drawer below the fixed top bar. Add the shared dimming backdrop and page scroll lock. Reuse `defaultLinks` and the former transient drawer state; preserve the desktop sidebar. Satisfies **AC-1**, **AC-2**, and **AC-3**.
- [x] Add drawer close behavior, active route styling, visible keyboard focus, and reduced motion support. Update focused navigation tests for mobile and desktop behavior. Satisfies **AC-3**, **AC-4**, and **AC-5**.

## Consequences

**Positive**:

- You can keep part of the current page in view while selecting a destination, with the rest dimmed behind the backdrop.
- The page does not jump when the drawer opens or closes.
- The backdrop provides an outside close action and prevents background scrolling while the drawer is open.
- Mobile and desktop continue to share the same page links and order.
- No new library, route, or persisted state is added.

**Negative / tradeoffs**:

- The drawer covers part of the page, the backdrop dims and blocks the rest, and background scrolling is unavailable while it is open.
- A fixed width that works for link labels may leave less page area visible on a narrow phone.

**Neutral**:

- The desktop sidebar remains unchanged; only the mobile navigation presentation is redesigned.

## Later decision

[Web spec 0029](0029-sidebar-navigation-sections.md) supersedes the flat link list and exact order in AC-3 for the current desktop sidebar. This specification is superseded; the current Settings mobile drawer is described in spec 0011.
