# 0019 · App shell layout redesign

**Date**: 2026-12-11
**Status**: Accepted

## Summary

Refine the existing desktop shell with a full height sidebar that can switch between a 280px expanded rail and a 72px icon only rail. Keep the existing routes, navigation, and mounted music player, and express layout values through named CSS properties. Use a translucent, blurred theme surface on the desktop sidebar to keep navigation clear over custom page backgrounds, while the player background remains transparent. A development only preview will show the shared components and both sidebar states without adding a production route.

## Requirements

**User stories**:

- As a person using the web app, I want a clear desktop sidebar and navbar so I can navigate the app within a consistent shell.
- As the designer, I want to inspect the actual shared shell components in a development preview so I can validate them before and during the live redesign.

**Acceptance criteria**:

- **AC-1**: At the existing `md` breakpoint and above, the main sidebar extends from the top to the bottom of the viewport. It is 280px wide when expanded and 72px wide when icon only. One named width property drives the sidebar, navbar left edge, and main content offset in both states.
- **AC-2**: Sidebar position, insets, link spacing, icon size, and player spacing use named CSS custom properties shared across themes. The approved values are 16px outer insets, 4px between links, 2px between the brand and links, 6px between each icon and label, 6px vertical link padding, 8px horizontal link padding, 22px icons, and 63px between the link group and player. The desktop sidebar uses `bg-base-100/80 backdrop-blur-md` to soften custom page backgrounds while keeping text and controls clear. The player background remains transparent. Component markup does not add raw layout or spacing values. The `dark` theme remains the only visual review target, with existing theme colors in use.
- **AC-3**: The sidebar uses the existing five links from `defaultLinks`, with their current labels, icons, destinations, order, and active route behavior. A desktop toggle beside the brand switches between expanded and icon only states. It is a native button, uses normal keyboard button activation, and has the accessible name `Collapse sidebar` when expanded and `Expand sidebar` when collapsed. In the icon only state, the wordmark and link labels are visually hidden, the toggle remains available to expand the sidebar, and each link keeps its accessible name and shows its label on hover or keyboard focus. The link area scrolls independently when needed. The sidebar starts expanded after a full page reload, keeps its state through in app navigation, and does not store the choice. Do not add full hiding, extra links, search, or profile content in this pass.
- **AC-4**: The same `MusicPlayer` instance remains mounted while navigating. In the expanded desktop sidebar, its transparent card shows the current track title and playback state, play or pause, and a settings icon for additional player information and song management. The card does not show profile or placeholder artwork. The main card has no song switch control or progress bar, and volume uses a centered vertical popover. When the rail is icon only, hide the player card without pausing playback. The player keeps its floating placement on mobile and on settings and auth routes.
- **AC-5**: The navbar uses named CSS custom properties for layout and spacing, with no raw layout or spacing values in component markup. Its controls, order, routes, and behavior stay unchanged. The brand appears in the desktop sidebar and remains in the navbar on mobile. The only other layout adjustment is the settings sidebar width defined in AC-7.
- **AC-6**: A development only route at `/dev/design-preview` presents the shared sidebar, navbar, and player individually, plus one composed shell preview. It uses the actual shared components, permits one preview mode at a time, and lets the sidebar toggle be exercised in both states. It uses the `dark` theme without changing the saved theme preference. Direct navigation and refresh work in development. The route is absent from production builds and navigation.
- **AC-7**: The existing mobile sidebar and mobile navigation remain unchanged. On desktop, the settings sidebar and its content offset use the same fixed 280px expanded width as the main app shell, and remain expanded when the main rail is collapsed. Settings route behavior, data model, API, and theme colors do not change in this feature.

## Decision

**Chosen option**: Option 2: Toggle the existing sidebar in place

Use the existing shared components and routes. Keep the 280px full height desktop rail, add a temporary 72px icon only state, and use one layout state to align the sidebar, navbar, and main content. The expanded width is intentionally compact, informed by the narrower navigation scale of apps such as TikTok. Use that same fixed width for the desktop settings sidebar to keep both areas cohesive, without making the settings rail collapse with the main shell. Keep the desktop brand in the sidebar, retain the mobile brand in the navbar, and hide only the player card while collapsed so playback continues. Use a translucent, blurred theme surface for the desktop sidebar and keep the player card background transparent.

**Implementation skills**: `vercel-composition-patterns` (`vercel-labs/agent-skills`, `.junie/skills/vercel-composition-patterns/`)

## Feature design

**Data model sketch**:

No new data model, persisted preference, or migration. Temporary expanded or icon only state is owned by the shared app shell and exposed to the default layout and player placement through context. The existing navigation definitions, theme store, music player store, and music provider remain authoritative.

**API surface**:

There are no HTTP endpoints. The feature changes only local route composition and presentation.

| Local surface             | Inputs                                                             | Result                                                                             | Access              | Errors                                                               |
| ------------------------- | ------------------------------------------------------------------ | ---------------------------------------------------------------------------------- | ------------------- | -------------------------------------------------------------------- |
| Main sidebar              | `defaultLinks`, active route, viewport, and shared collapsed state | Existing links in a 280px expanded or 72px icon only rail                          | Existing app routes | Existing route handling                                              |
| Sidebar toggle            | Shared app shell state                                             | Switch between expanded and icon only states                                       | Desktop main shell  | Starts expanded after reload; state remains during in app navigation |
| Navbar and content offset | Shared sidebar width property                                      | Navbar and page content align with the active rail width                           | Existing app routes | Existing component behavior                                          |
| Player placement          | Active route group, viewport, and collapsed state                  | One player instance, docked, floating, or visually hidden by state                 | Existing app routes | Playback remains active when its card is hidden                      |
| Design preview            | Development build and selected preview mode                        | One shared component view or the composed shell, with both sidebar states testable | Development only    | Standard not found behavior in production                            |

**Value sourcing**:

| Action                              | Value produced or displayed                                                                                                 | Source                                                                                                                                                                                            |
| ----------------------------------- | --------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Size and align the sidebar          | 280px expanded and 72px icon only                                                                                           | User selected fixed and collapsed widths; the expanded width is deliberately compact, and the same `--default-sidebar-width` property is consumed by the sidebar, navbar, and main content offset |
| Size and align the settings sidebar | 280px, remaining expanded independently of the main rail                                                                    | User selected the same desktop sidebar width for a cohesive shell; the settings sidebar and content offset use `--sidebar-width`                                                                  |
| Position the sidebar                | Starts at the viewport top and ends at the viewport bottom                                                                  | User selected full height placement and the named viewport edge inset                                                                                                                             |
| Choose desktop layout               | Sidebar and toggle visibility                                                                                               | Existing Tailwind `md` breakpoint                                                                                                                                                                 |
| Set sidebar insets and gaps         | 16px outer insets, 4px link gap, 2px brand gap, 6px icon gap, 6px by 8px link padding, 22px icons, and 63px player gap      | User approved geometry and existing semantic CSS properties                                                                                                                                       |
| Toggle sidebar state                | Expanded or icon only; expanded on full page load                                                                           | User choice; transient state shared from the app shell and not persisted                                                                                                                          |
| Render icon only links              | Accessible link names and hover or focus labels                                                                             | Existing `defaultLinks` labels                                                                                                                                                                    |
| Render sidebar navigation           | Link labels, icons, destinations, and order                                                                                 | `defaultLinks` in `Sidebar/Default/constants/links.tsx`                                                                                                                                           |
| Mark the active link                | Current selected destination                                                                                                | React Router link state                                                                                                                                                                           |
| Place or hide the player card       | Docked in expanded desktop rail, hidden in icon only rail, floating on mobile and other route groups                        | Active route group, viewport, shared collapsed state, and existing `MusicPlayer` instance                                                                                                         |
| Render player details               | Track title, playback state, play or pause, settings menu, no artwork or progress bar, and centered vertical volume popover | Current song and playback stores plus the user approved player composition                                                                                                                        |
| Render navbar controls              | Current control set and order; brand in the mobile navbar only                                                              | `Navbar/components/Index.tsx` and its existing child components                                                                                                                                   |
| Set navbar layout and spacing       | Current control arrangement and spacing relationships                                                                       | Existing navbar composition and `docs/design.md`, expressed as named CSS custom properties                                                                                                        |
| Select the preview theme            | `dark` theme                                                                                                                | `DEFAULT_THEME`; apply locally in the preview without updating persisted theme state                                                                                                              |
| Expose the preview route            | Route availability                                                                                                          | `import.meta.env.DEV`; no production route or navigation entry                                                                                                                                    |

**Key invariants**:

- The desktop sidebar spans the viewport height. One active width property aligns the sidebar, navbar, and main content in both states.
- The desktop sidebar uses a translucent theme surface with backdrop blur, while the player card background remains transparent.
- The settings sidebar and its content offset use the same 280px expanded width as the main shell, independently of the main rail's collapsed state.
- The link area may scroll, but the desktop player stays at the bottom of the main sidebar.
- The icon only state changes presentation and width, not navigation destinations or behavior. The full hide state is not part of this feature.
- The sidebar starts expanded after reload. The shared app shell owns transient state, so it remains through in app navigation without local storage or account sync.
- The existing navigation links, labels, icons, order, routes, and active route behavior remain unchanged.
- The player is mounted once and keeps its provider, YouTube host, store state, and playback when its card is hidden or repositioned.
- The settings and auth routes keep the floating player. The mobile sidebar, mobile navigation, and mobile floating player remain unchanged.
- The development preview uses the same shared components as the live app. It displays one preview mode at a time so stateful controls are not duplicated.
- No color values, theme definitions, feature behavior, or unrelated components change.

**Security model**:

This is a presentation change. The preview route exists only in development builds, adds no data access or permissions, and is not included in production routing.

**Configuration required**:

None.

**Critical test scenarios**:

- Check the expanded desktop rail at narrow, typical, and wide viewport sizes. Verify its fixed 280px width, full viewport height, shared navbar and main content alignment, approved insets, independently scrolling links, translucent theme surface, backdrop blur, and transparent player background. Verifies **AC-1**, **AC-2**, and **AC-3**.
- Toggle to the 72px icon only state and back. Confirm the sidebar, navbar, and main content share the same width, the wordmark is hidden, the control remains accessible, and link names appear on hover or keyboard focus while remaining accessible to assistive technology. Verifies **AC-1** and **AC-3**.
- Collapse the rail, navigate within the app, and reload. Confirm the state remains during client navigation and returns expanded after reload. Verifies **AC-3**.
- Confirm all five links retain their labels, icons, destinations, order, and active state, and that the link area can scroll independently. Verifies **AC-3**.
- Start playback, collapse the rail, and confirm the card is hidden but playback and the mounted player remain active. Expand it and confirm the card has no artwork or progress bar and shows the approved player controls, song menu, and centered vertical volume popover. Navigate to settings and auth and confirm the player floats there. Verifies **AC-4** and **AC-7**.
- Compare navbar controls, order, routes, and behavior with the current version. Confirm the desktop brand is in the sidebar, the mobile brand remains in the navbar, and layout and spacing use named properties. Verifies **AC-5**.
- Open and refresh `/dev/design-preview` in development. Switch among the individual component views and composed shell, test both sidebar states, confirm shared components and the `dark` theme are used, and confirm the saved theme preference is unchanged. Verify the route is absent from a production build. Verifies **AC-6**.
- Confirm mobile navigation remains unchanged, and verify the desktop settings sidebar and content offset remain 280px even when the main rail is collapsed. Confirm settings routes remain pages with existing behavior. Verifies **AC-7**.

## Build plan

Follow the Skateboard approach by keeping the completed preview and shell as the usable whole, then adding the icon only state to the existing desktop sidebar. Preserve the current shell rather than introducing a second implementation.

1. [x] Add a shared router parent that keeps the single `MusicPlayer` mounted and derives its placement from the active route group and viewport. Preserve existing route URLs and provider state. Satisfies **AC-4** and **AC-7**.
2. [x] Add the development only `/dev/design-preview` route with one active view at a time for the shared sidebar, navbar, player, and composed shell. Apply the `dark` theme locally and exclude the route from production. Satisfies **AC-6**.
3. [x] Add semantic shell layout properties and update the full height 280px desktop sidebar and main content offset. Preserve `defaultLinks`, allow the link area to scroll, move the desktop brand into the sidebar, and dock the player at the rail bottom. Satisfies **AC-1**, **AC-2**, **AC-3**, **AC-4**, **AC-5**, and **AC-7**.
4. [x] Apply the separate navbar layout and spacing pass using named properties while preserving its controls, order, routes, and behavior. Keep the brand in the navbar on mobile. Satisfies **AC-5**.
5. [x] Add focused tests for the existing expanded shell geometry, player continuity and placement, navigation behavior, the development preview, production route exclusion, and unchanged mobile behavior. Satisfies the existing parts of **AC-1** through **AC-7**.
6. [x] Add transient expanded and icon only desktop state with a 72px width, accessible toggle and link names, shared shell offsets, and hidden player card while preserving playback. Add focused tests for navigation, reload, and player behavior. Satisfies **AC-1**, **AC-3**, **AC-4**, **AC-6**, and **AC-7**.
7. [x] Align the desktop settings sidebar and content offset with the same fixed 280px expanded width as the app shell, without coupling settings to the collapsed state. Add a focused regression check. Satisfies **AC-5** and **AC-7**.

## Consequences

**Positive**:

- The desktop sidebar and navbar can be refined in sequence without replacing the existing shell.
- The preview gives the shared components a stable place for design review and testing.
- The existing navigation definitions and one active music player remain the source of truth.
- The icon only state gives the desktop shell a compact navigation option without adding a stored preference or changing routes.
- Matching the settings sidebar width to the expanded app rail gives desktop navigation a consistent geometry.

**Negative / tradeoffs**:

- Shared transient state must reach the sidebar, navbar, content offset, and player placement so they remain aligned while toggling.
- The translucent, blurred sidebar surface slightly softens custom page backgrounds beneath it.
- The player controls are unavailable while its card is hidden, though audio continues. The icon only state may be less discoverable until labels are revealed by pointer or keyboard focus.
- The layout properties are shared shell geometry, so their values apply with every color theme even though `dark` is the only theme reviewed here.
- The current mobile sidebar mismatch remains until a separate mobile design is agreed.

**Neutral**:

- No data migration, server API, new package, or color theme change is needed.
- The settings modal idea and its direct refresh behavior remain outside this decision.

## Follow-up

- [ ] After reviewing the icon only desktop state, decide whether to design a fully hidden desktop sidebar as a separate follow up.
- [ ] Revisit the 280px expanded rail if future design feedback favors a wider desktop navigation area.
- [ ] Design the mobile sidebar separately when its reference image is available.
- [ ] Decide the settings modal route presentation, including direct refresh behavior, as a separate feature.

## Rationale

See [rationale.md](rationale.md) for the context, options considered, and decision rationale.
