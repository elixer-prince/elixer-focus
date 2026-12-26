# 0023. Settings Route Modal Presentation

**Date**: 2026-12-15
**Status**: In Progress

## Summary

Keep the existing settings URLs, but let in app settings open over the app page already in view. Direct links continue to render the existing full settings page. Use browser history for navigation and a large desktop dialog that fills the phone screen on mobile.

## Context

The settings destinations are separate React Router routes under `/settings`. The Settings link in the desktop app sidebar opens `/settings/timer`, and the settings sidebar exposes Calendar, Timer, Time Format, and Themes. Navigating to a settings route currently replaces the app layout with the full settings layout, so the page a person was using is no longer visible.

Settings URLs also need to work when opened directly or refreshed. Timer settings hold unsaved edits as local drafts and already block navigation and page refresh when those drafts could be lost. The default app layout and settings layout each mount common app services, so rendering both layouts together without separating their responsibilities would duplicate those services.

## Requirements

**User stories**:

- As someone using the app, I want Settings to open over the page I was using so I can return to my work in context.
- As someone opening a saved settings URL, I want the destination to work even when no app page was opened first.

**Acceptance criteria**:

- **AC-1**: Activating the Settings link in the desktop app sidebar from an app route opens `/settings/timer` over that same route. The settings URL remains in the address bar, and the previous route remains mounted behind the dialog. It is visible around the dialog on desktop and remains underneath the full screen dialog on mobile.
- **AC-2**: When the dialog is open, its settings navigation contains Calendar (`/settings/calendar`), Timer (`/settings/timer`), Time Format (`/settings/time-format`), and Themes (`/settings/themes`) in the order defined by `settingsLinks`. Selecting a destination updates the URL, active link, and page content within the same dialog, while retaining the original background route.
- **AC-3**: A dedicated native `<dialog>` contains the existing settings navigation and selected settings page without changing their controls or content. It is large and centered on desktop, with the background visible around it, and fills the viewport on mobile at the existing settings navigation `sm` breakpoint. It uses existing theme surfaces, keeps settings content usable through internal scrolling, and does not introduce horizontal overflow.
- **AC-4**: A direct visit to any of the four settings URLs without a valid background route renders the existing full page settings layout. The `/settings` index continues to render as it does today and is not included in the modal destinations.
- **AC-5**: Refreshing an in app settings dialog restores the same settings URL over its original background route when the browser history entry contains valid background state. If that state is missing or invalid, the route falls back to the full page settings layout.
- **AC-6**: Opening settings and switching between settings destinations create browser history entries. Browser Back visits earlier settings destinations in the dialog and then returns to the background route; browser Forward reverses those transitions. The visible close control, Escape, and backdrop click return directly to the original background route in one action, even after several settings destinations have been visited.
- **AC-7**: The existing Timer settings navigation blocker and page refresh warning remain active. Choosing to stay after a blocked modal dismissal or destination change leaves the current settings page and draft values intact; choosing to leave continues the requested navigation.
- **AC-8**: The dialog has the accessible name `Settings`, moves focus into the dialog, and moves focus to the active settings page heading when a destination changes. Keyboard interaction remains within the dialog, and closing it returns focus to the control that opened it. The background cannot receive pointer or keyboard input while the dialog is open. The app background remains the sole owner of common app services, including the timer modal, session reflection modal, toast layer, and coordinators, so they are not mounted twice.

## Options considered

### Option 1: Extend the existing settings routes in place

Use React Router location state (small data attached to a browser history entry) to remember the route behind an in app settings visit. Render the existing settings content in a large dialog when valid background state is present, and keep the current full page layout for direct visits.

**Pros**:
- Keeps all four public settings URLs and existing settings screens.
- Uses browser history for Back and Forward without adding a routing package or a second state store.
- Direct visits retain a useful full page fallback.

**Cons**:
- The route presentation must distinguish an in app visit from a direct visit.
- Modal close behavior must account for multiple settings history entries and the existing unsaved draft blocker.

### Option 2: Add a parallel modal shell and migrate in stages

Keep the current full page settings layout and build a second settings presentation for in app navigation, switching destinations to the new shell as they are verified.

**Pros**:
- Allows the modal shell to be validated while the current full page layout remains available.
- Provides a clear rollback path during a staged transition.

**Cons**:
- Maintains two presentation shells and increases the risk that settings links or visual behavior drift.
- Requires extra routing and test coverage without changing settings content or data.

### Option 3: Replace settings routes with an always modal layout

Make every settings visit use a modal presentation and provide a separate fallback for direct visits.

**Pros**:
- Gives in app and direct visits one primary presentation.
- Avoids choosing a presentation based on background route state.

**Cons**:
- A direct visit has no previous app page to show behind the dialog.
- It still needs a fallback to meet the requirement that direct settings URLs render as a full page.

## Decision

**Chosen option**: Option 1: Extend the existing settings routes in place

Keep the existing route paths and screens, use React Router location state to render in app settings in a dedicated native `<dialog>` over the captured app route, and use the existing full page settings layout when there is no valid background route.

**Implementation skills**: `web-design-guidelines` (`vercel-labs/agent-skills`, `.agents/skills/web-design-guidelines/`) · `vercel-composition-patterns` (`vercel-labs/agent-skills`, `.agents/skills/vercel-composition-patterns/`)

## Rationale

The existing settings screens and their URLs already work, while the agreed change is only how those screens appear when opened from the app. Keeping route state in browser history preserves the URL, background page, refresh behavior, and Back and Forward semantics without adding a second navigation system.

The current settings layout also owns shared app services. Reusing its visual shell inside the dialog while leaving those services with the background app avoids duplicate timer and reflection dialogs, toast layers, or coordinators. The direct visit fallback preserves the current standalone experience and the timer settings draft guard.

## Feature design

**Data model sketch**:

No persisted data model or migration is needed. Browser history state carries `backgroundLocation`, the full app location that sits behind the dialog, and `settingsModalDepth`, a positive whole number that starts at 1 for the first settings route and increases by 1 for each settings destination opened from the dialog. This state is not saved in application storage or account sync.

**State transitions**:

| Current state | Trigger | Result |
| --- | --- | --- |
| App route | Activate the Settings link in the desktop app sidebar | Push `/settings/timer` with the current full location as `backgroundLocation` and `settingsModalDepth` 1; render settings in a dialog. |
| Settings dialog | Select another settings destination | Push the selected existing settings URL, keep the same background location, and increase `settingsModalDepth` by 1. |
| Settings dialog | Browser Back or Forward | Move one browser history entry at a time; the dialog stays open for settings entries and closes when history returns to the background route. |
| Settings dialog | Activate close, press Escape, or click the backdrop | Navigate back by `settingsModalDepth` entries to the original background route, subject to the existing navigation blocker. |
| Settings route without valid background state | Open the URL directly or encounter invalid saved route state | Render the existing full page settings layout. |
| Settings dialog | Refresh with valid background state | Restore the current settings URL and original background route from the browser history entry. |
| Timer settings with unsaved drafts | Attempt a blocked route change, close, or page refresh | Keep the current route and draft values if the person stays; continue the requested action if they choose to leave. |

**API surface**:

There are no HTTP endpoints. The feature changes local route composition and presentation only.

| Local surface | Key inputs | Result | State source | Failure handling |
| --- | --- | --- | --- | --- |
| Sidebar Settings link | Current React Router location and `/settings/timer` target | Settings URL opens over the current app route | Browser history location state | Without valid background state, render the full page settings layout. |
| Settings navigation | Current settings URL and `settingsLinks` | Active destination and settings page update in the dialog | Existing settings route definitions | Existing router not found behavior remains in force. |
| Dialog close actions | Original background location and settings history depth | Return to the app route in one action | Current browser history entries | The existing Timer settings blocker may keep the dialog open. |
| Direct settings visit | One of the four existing settings URLs without background state | Render the existing full page settings layout | Current URL | Existing route and error behavior remain unchanged. |

**Value sourcing**:

| Action | Value produced or displayed | Source |
| --- | --- | --- |
| Open Settings from the app | Target URL `/settings/timer` | `SettingsLink` in the desktop app sidebar |
| Display settings navigation | Labels, paths, icons, and order for the four destinations | Existing `settingsLinks` definition |
| Display the page behind the dialog | Full app route, including path, search, and hash | React Router location immediately before opening settings |
| Display the selected settings page | Settings route content and active destination | Current settings URL and existing route components |
| Select dialog presentation | In app dialog or direct full page | Presence and validity of the background location in browser history state |
| Close all dialog history entries | `settingsModalDepth`, initialized to 1 and increased by 1 for each settings destination push | Transient browser history state |
| Name the dialog | Accessible name `Settings` | Fixed dialog label |
| Focus a selected destination | Heading to focus after settings navigation | Existing heading in the active settings route component |
| Show the unsaved changes prompt | Whether Timer settings have unsaved drafts | Existing `useValidation` state and `useBlocker` in Timer settings |
| Render shared app services | Timer and reflection dialogs, toasts, and coordinators | The background app layout, mounted once while it is visible |
| Size the settings presentation | Large centered desktop dialog and full viewport mobile presentation | Confirmed design choice and the existing settings navigation `sm` breakpoint |

**Key invariants**:

- The four existing settings URLs remain unchanged; `/settings` remains outside the modal flow.
- Every settings history entry opened from the app retains the original background location and its depth, starting at 1 and increasing by 1 for each settings destination push.
- Browser Back and Forward follow individual history entries; explicit close actions return to the original background in one action.
- Direct visits and invalid background state use the existing full page settings layout.
- The modal view reuses the settings visual shell but does not mount shared app services a second time.
- Existing settings controls, validation, saving, persistence, and coordinator behavior remain unchanged.
- The background is not interactive while the dialog is open, and focus is restored when the dialog closes.
- No server API, new dependency, persisted setting, or data migration is introduced.

**Security model**:

This is a presentation change. It adds no data access or permissions, and existing route access and settings ownership remain unchanged.

**Critical test scenarios**:

- Open Settings from a representative app route, verify `/settings/timer` is the current URL, and confirm the exact previous route remains visible behind it. Verify **AC-1**.
- Visit each of the four settings destinations from inside the dialog. Confirm the selected route, active link, content, and original background are correct. Verify **AC-2**.
- Check the dialog at desktop and mobile widths, across supported themes. Confirm the desktop margins, full viewport mobile layout, internal content scrolling, no horizontal overflow, accessible name, focus handling, and inert background. Verify **AC-3** and **AC-8**.
- Open each settings URL directly without background state and refresh it. Confirm the full page layout appears, and confirm `/settings` is unchanged. Verify **AC-4**.
- Open settings in app and refresh the dialog route. Confirm the same settings URL and background are restored; remove or invalidate the background state and confirm the full page fallback. Verify **AC-5**.
- Visit multiple settings destinations in the dialog. Confirm Back moves through settings entries and then returns to the background, Forward reverses that path, and each visible close action returns directly to the background. Verify **AC-6**.
- Edit Timer settings without saving, attempt each modal dismissal and a settings destination change, then choose Stay and Leave. Confirm drafts remain when staying, navigation completes when leaving, and the existing refresh warning remains active. Verify **AC-7**.
- Render the app background with the settings dialog and verify timer and reflection dialogs, toast layer, and coordinators are not mounted twice. Verify **AC-8**.

## Build plan

Follow the Skateboard approach by first shipping one complete route through background capture, dialog presentation, and direct URL fallback, then extend that path to every settings destination and harden its history and responsive behavior.

1. Separate the reusable settings visual shell from the full page layout that owns shared services, then render `/settings/timer` in a native `<dialog>` over a captured app route while preserving the direct visit fallback. Verify shared app services remain mounted only once. Satisfies **AC-1**, **AC-4**, and **AC-8**.
2. Connect all four existing settings destinations to the dialog shell, preserving their current URLs, active link state, content, and original background location. Satisfies **AC-2** and **AC-3**.
3. Add history depth, Back and Forward behavior, direct close actions, refresh restoration, and the existing Timer settings navigation blocker behavior. Satisfies **AC-5**, **AC-6**, and **AC-7**.
4. Finish the desktop and mobile dialog sizing, keyboard and focus behavior, background inertness, theme treatment, and focused route and component tests. Satisfies **AC-3** and **AC-8**.

## Consequences

**Positive**:
- People can open settings without losing the app page they were using or the existing settings URLs.
- Direct links and refreshes retain a stable full page fallback.
- Existing settings content, controls, and saved behavior remain authoritative.

**Negative / tradeoffs**:
- Route state and settings history depth add navigation logic that must stay consistent across all four links.
- On mobile, the full screen dialog hides the background visually while it is open.
- The settings visual shell must be separated from layout services to avoid duplicate app behavior.

**Neutral**:
- No settings data, API, or persisted preferences change.
- The settings routes remain ordinary URLs when no valid background route is present.