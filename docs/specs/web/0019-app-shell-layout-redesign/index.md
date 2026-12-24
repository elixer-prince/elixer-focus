# 0019 · App shell layout redesign

**Date**: 2026-12-21
**Status**: Accepted

## Summary

Keep the desktop sidebar as a 72px icon rail at rest. Hover or keyboard focus opens its 280px navigation panel over the page, without moving the navbar or main content. Keep a compact music control reachable from the rail, and have the full player card follow the sidebar's shared hover or keyboard focus state. Mobile navigation, settings navigation, routes, and the single mounted player remain unchanged.

## Requirements

**User stories**:

- As a person using the web app, I want a clear desktop sidebar and navbar so I can navigate the app within a consistent shell.
- As the designer, I want to inspect the actual shared shell components in a development preview so I can validate them before and during the live redesign.

**Acceptance criteria**:

- **AC-1**: At the existing `md` breakpoint and above, the main sidebar is a 72px icon rail at rest. Hovering the sidebar or moving keyboard focus into it opens the 280px navigation panel over the page. The panel does not change the navbar left edge or main content offset, which remain aligned to the 72px rail.
- **AC-2**: Sidebar position, insets, link spacing, icon size, and player spacing use named CSS custom properties shared across themes. The approved values are 16px outer insets, 4px between links, 2px between the brand and links, 6px between each icon and label, 6px vertical link padding, 8px horizontal link padding, 22px icons, and 63px between the link group and player. The desktop sidebar uses `bg-base-100/80 backdrop-blur-md` to soften custom page backgrounds while keeping text and controls clear. The player background remains transparent. Component markup does not add raw layout or spacing values. The `dark` theme remains the only visual review target, with existing theme colors in use.
- **AC-3**: The sidebar uses the existing five links from `defaultLinks`, with their current labels, icons, destinations, order, and active route behavior. It stays icon only until hovered or focused, then reveals the wordmark and link labels in the overlay. It closes when the pointer and keyboard focus both leave it. Remove the explicit collapse toggle. Links retain accessible names and normal keyboard navigation. The link area scrolls independently when needed. The sidebar starts collapsed after a full page reload, keeps no user preference, and does not add full hiding, extra links, search, or profile content.
- **AC-4**: The same `MusicPlayer` instance remains mounted while navigating. In the collapsed desktop rail, a compact play or pause control remains visible and usable. The full card's visibility follows the main sidebar's shared expansion state: it appears when the sidebar is hovered or has keyboard focus, and returns to compact form when neither remains. The transparent player card overlays the page and shows the current track title and playback state, play or pause, and a settings icon for additional player information and song management. The full card does not show profile or placeholder artwork or a progress bar, and volume uses a centered vertical popover. The player keeps its floating placement on mobile and on settings and auth routes.
- **AC-5**: The navbar uses named CSS custom properties for layout and spacing, with no raw layout or spacing values in component markup. Its controls, order, routes, and behavior stay unchanged. On desktop it remains offset by the 72px rail even while the navigation overlay is open. The brand appears in the desktop sidebar and remains in the navbar on mobile. The settings sidebar width remains as defined in AC-7.
- **AC-6**: A development only route at `/dev/design-preview` presents the shared sidebar, navbar, and player individually, plus one composed shell preview. It uses the actual shared components, permits one preview mode at a time, and lets the rail, hover or focus overlay, and compact player control be exercised. It uses the `dark` theme without changing the saved theme preference. Direct navigation and refresh work in development. The route is absent from production builds and navigation.
- **AC-7**: The existing mobile sidebar and mobile navigation remain unchanged. On desktop, the settings sidebar and its content offset keep their fixed 280px width and do not respond to the main rail's hover state. Settings route behavior, data model, API, and theme colors do not change in this feature.

## Decision

**Chosen option**: Option 2: Expand the existing sidebar over content on hover

Keep one shared desktop sidebar, fixed at 72px when idle. Hover or keyboard focus expands its existing navigation to 280px over page content, while the navbar and main content remain offset by 72px. Remove the explicit toggle. Keep a compact play or pause control at the bottom of the idle rail; the existing full player card follows the same shared sidebar expansion state. Reuse the current routes, links, provider, and player instance. Leave the settings sidebar and mobile layouts unchanged.

**Implementation skills**: `vercel-composition-patterns` (`vercel-labs/agent-skills`, `.junie/skills/vercel-composition-patterns/`)

## Feature design

**Data model sketch**:

No new data model, persisted preference, or migration. Transient pointer and focus state is owned by the shared app shell and exposed through its existing context. The main sidebar's rail width remains fixed; its visual panel expansion does not change navbar or page offsets. Existing navigation definitions, theme store, music player store, and music provider remain authoritative.

**API surface**:

There are no HTTP endpoints. The feature changes only local route composition and presentation.

| Surface                   | Inputs                                                    | Result                                                                            | Scope              |
| ------------------------- | --------------------------------------------------------- | --------------------------------------------------------------------------------- | ------------------ |
| Main sidebar              | `defaultLinks`, active route, viewport, pointer, and focus | 72px rail; 280px overlay while hovered or focused                                 | Existing app routes |
| Sidebar expansion         | Pointer hover or keyboard focus within the rail           | Show or hide labels and the overlay without changing page geometry               | Desktop main shell |
| Navbar and content offset | Fixed 72px desktop rail                                   | Navbar and page content keep their offset while the sidebar overlays them        | Existing app routes |
| Player placement          | Active route group, viewport, and shared sidebar expansion state | One player instance; compact rail control, expanded card, or existing floating UI | Existing app routes |
| Design preview            | Development build and selected preview mode              | Shared components exercise rail, overlay, and compact player states              | Development only   |

**Value sourcing**:

| Action                              | Value produced or displayed                                                                                                 | Source                                                                                                                                                                                            |
| ----------------------------------- | --------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Size and align the sidebar          | 72px rail and 280px overlay                                                                                                | `--sidebar-collapsed-width` sizes the rail; `--default-sidebar-width` sizes navbar and content offsets; `--sidebar-width` sizes the overlay |
| Size and align the settings sidebar | 280px, remaining expanded independently of the main rail                                                                    | User selected the same desktop sidebar width for a cohesive shell; the settings sidebar and content offset use `--sidebar-width`                                                                  |
| Position the sidebar                | Starts at the viewport top and ends at the viewport bottom                                                                  | User selected full height placement and the named viewport edge inset                                                                                                                             |
| Choose desktop layout               | Rail and hover or focus overlay visibility                                                                                  | Existing Tailwind `md` breakpoint                                                                                                                                                                 |
| Set sidebar insets and gaps         | 16px outer insets, 4px link gap, 2px brand gap, 6px icon gap, 6px by 8px link padding, 22px icons, and 63px player gap      | User approved geometry and existing semantic CSS properties                                                                                                                                       |
| Expand sidebar                      | Hover or focus within the desktop rail; collapsed after reload                                                               | Transient pointer and focus state in the shared app shell; not persisted                                                                                                                         |
| Render icon only links              | Accessible link names and hover or focus labels                                                                             | Existing `defaultLinks` labels                                                                                                                                                                    |
| Render sidebar navigation           | Link labels, icons, destinations, and order                                                                                 | `defaultLinks` in `Sidebar/Default/constants/links.tsx`                                                                                                                                           |
| Mark the active link                | Current selected destination                                                                                                | React Router link state                                                                                                                                                                           |
| Place or show the player            | Compact play or pause control in the rail; full card while the sidebar is expanded; floating on mobile and other route groups | Active route group, viewport, shared sidebar hover or focus state, and existing `MusicPlayer` instance                                                                                           |
| Render player details               | Track title, playback state, play or pause, settings menu, no artwork or progress bar, and centered vertical volume popover | Current song and playback stores plus the user approved player composition                                                                                                                        |
| Render navbar controls              | Current control set and order; brand in the mobile navbar only                                                              | `Navbar/components/Index.tsx` and its existing child components                                                                                                                                   |
| Set navbar layout and spacing       | Current control arrangement and spacing relationships                                                                       | Existing navbar composition and `docs/design.md`, expressed as named CSS custom properties                                                                                                        |
| Select the preview theme            | `dark` theme                                                                                                                | `DEFAULT_THEME`; apply locally in the preview without updating persisted theme state                                                                                                              |
| Expose the preview route            | Route availability                                                                                                          | `import.meta.env.DEV`; no production route or navigation entry                                                                                                                                    |

**Key invariants**:

- The desktop sidebar spans the viewport height. Its 72px rail stays fixed, and the 280px overlay does not change navbar or main content offsets.
- The desktop sidebar uses a translucent theme surface with backdrop blur, while the player card background remains transparent.
- The settings sidebar and its content offset use the same 280px expanded width as the main shell, independently of the main rail's collapsed state.
- The link area may scroll. The compact player control stays at the bottom of the rail, and its full card overlays the page while the shared sidebar state is expanded.
- The rail expands on pointer hover or keyboard focus and closes only when neither remains within the sidebar. There is no explicit toggle.
- The sidebar starts collapsed after reload. Its transient interaction state is not stored or synced.
- The existing navigation links, labels, icons, order, routes, and active route behavior remain unchanged.
- The player is mounted once and keeps its provider, YouTube host, store state, and playback while switching between its compact control, full card, and floating placement.
- The settings and auth routes keep the floating player. The mobile sidebar, mobile navigation, and mobile floating player remain unchanged.
- The development preview uses the same shared components as the live app. It displays one preview mode at a time so stateful controls are not duplicated.
- No color values, theme definitions, data model, API, or unrelated components change.

**Security model**:

This is a presentation change. The preview route exists only in development builds, adds no data access or permissions, and is not included in production routing.

**Configuration required**:

None.

**Critical test scenarios**:

- At narrow, typical, and wide desktop sizes, verify the 72px rail and 280px overlay, full viewport height, fixed navbar and main content offsets, approved insets, independently scrolling links, translucent theme surface, backdrop blur, and transparent player background. Verifies **AC-1**, **AC-2**, and **AC-5**.
- Hover over the rail, then move the pointer away. Confirm the navigation overlay appears and closes without changing the navbar or main content geometry. Tab into and out of the rail and confirm focus opens the overlay and focus leaving it closes the overlay. Verify there is no toggle and links retain accessible names. Verifies **AC-1** and **AC-3**.
- Navigate within the app while the rail is hovered or focused, then reload. Confirm routes and active link behavior remain intact and the rail starts collapsed after reload. Verifies **AC-3**.
- Confirm all five links retain their labels, icons, destinations, order, and active state, and that the link area can scroll independently. Verifies **AC-3**.
- Start playback and confirm the compact play or pause control remains usable in the rail. Hover the sidebar or move keyboard focus into it and verify the full card expands with the shared sidebar state, overlays content, retains playback, and shows the approved controls without artwork or a progress bar. Confirm hovering or focusing the player alone does not independently expand it. Confirm settings and auth routes keep the floating player and mobile placement is unchanged. Verifies **AC-4** and **AC-7**.
- Compare navbar controls, order, routes, and behavior with the current version. Confirm the desktop brand is in the sidebar, the mobile brand remains in the navbar, and layout and spacing use named properties. Verifies **AC-5**.
- Open and refresh `/dev/design-preview` in development. Switch among the individual component views and composed shell, test hover and focus expansion plus the compact player control, confirm shared components and the `dark` theme are used, and confirm the saved theme preference is unchanged. Verify the route is absent from a production build. Verifies **AC-6**.
- Confirm mobile navigation remains unchanged, and verify the desktop settings sidebar and content offset remain 280px regardless of main rail hover or focus. Confirm settings routes remain pages with existing behavior. Verifies **AC-7**.

## Build plan

Follow the Skateboard approach by updating the existing desktop shell as one usable whole. Preserve the current sidebar, links, provider, and player instance rather than introducing a second implementation.

1. [x] Update `SidebarLayoutProvider`, the desktop sidebar, and shell CSS so the sidebar starts as a 72px rail and opens a 280px overlay on hover or focus. Keep navbar and main offsets fixed at 72px, and remove the explicit toggle. Satisfies **AC-1**, **AC-2**, **AC-3**, and **AC-5**.
2. [x] Keep the existing navigation links and preview route, and update the preview to exercise the idle rail, overlay, and keyboard focus behavior. Satisfies **AC-3** and **AC-6**.
3. [x] Keep the single mounted player and add the compact rail play or pause control, with the full card following the shared sidebar hover or focus state. Preserve floating placement on mobile, settings, and auth routes. Satisfies **AC-4** and **AC-7**.
4. [x] Add focused regression tests for pointer and keyboard expansion, no content reflow, player reachability and continuity, preview behavior, and unchanged mobile and settings layouts. Satisfies **AC-1** through **AC-7**.

## Consequences

**Positive**:

- The desktop sidebar and navbar can be refined in sequence without replacing the existing shell.
- The preview gives the shared components a stable place for design review and testing.
- The existing navigation definitions and one active music player remain the source of truth.
- The fixed rail keeps page width available while preserving quick access to navigation and music controls.
- Matching the settings sidebar width to the expanded app rail gives desktop navigation a consistent geometry.

**Negative / tradeoffs**:

- The overlay can cover page content while open. Its hover and focus state must stay reliable as pointer or keyboard focus moves through the rail.
- The translucent, blurred sidebar surface slightly softens custom page backgrounds beneath it.
- The compact player control exposes fewer actions than the full card; the expanded card covers part of the page while in use.
- The layout properties are shared shell geometry, so their values apply with every color theme even though `dark` is the only theme reviewed here.

**Neutral**:

- No data migration, server API, new package, or color theme change is needed.
- The settings modal idea and its direct refresh behavior remain outside this decision.

## Follow-up

- [ ] Revisit the 280px overlay if future design feedback favors a wider desktop navigation panel.
- [ ] Design the mobile sidebar separately when its reference image is available.
- [ ] Decide the settings modal route presentation, including direct refresh behavior, as a separate feature.

## Rationale

See [rationale.md](rationale.md) for the context, options considered, and decision rationale.
