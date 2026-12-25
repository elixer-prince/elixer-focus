# Verify: app shell layout redesign · spec 0019 · updated 2026-12-25

_Steps derived from spec 0019 acceptance criteria. `/check verify` runs these; `/test` locks the durable ones._

## UI / manual

- [ ] Check narrow, typical, and wide desktop sizes. Confirm the idle rail is 72px wide, the overlay is 280px wide, the sidebar spans the viewport height, and navbar and main content offsets stay at 72px. → AC-1
- [ ] Compare the named inset, link, icon, and player spacing properties with the approved values. Confirm the sidebar uses `bg-base-100/80 backdrop-blur-md` and keeps text and controls clear over custom page backgrounds, the player background remains transparent, and review colors in `dark`. → AC-2
- [ ] At the existing `md` breakpoint and above, hover over the rail and move keyboard focus into and out of it. Confirm the 280px overlay opens and closes, labels remain accessible, and there is no explicit toggle. Verify navbar and main content do not move. → AC-1, AC-3, AC-5
- [ ] Navigate within the app, then reload. Confirm routes and active links remain intact and the rail starts collapsed after reload. → AC-3
- [ ] Confirm every link in `defaultLinks` retains its configured label, icon, destination, order, and active state. On a short desktop viewport, confirm the links scroll independently. → AC-3
- [ ] Start playback and confirm the compact play or pause control remains visible and usable in the rail. Hover the sidebar or move keyboard focus into it and confirm the full player card opens with the shared sidebar state; move the pointer and focus away and confirm it returns to compact form. Confirm hovering or focusing the player alone does not independently expand it. Verify the same player remains mounted and retains its approved track details, settings menu, and centered vertical volume popover. → AC-4
- [ ] Navigate among the main app, settings, and auth routes. Confirm the player floats on settings and auth, and mobile navigation and player placement remain unchanged. → AC-4, AC-7
- [ ] Compare navbar controls and behavior with the current version. Confirm link destinations come from the shared route definitions, the brand is in the desktop sidebar and remains in the mobile navbar, and layout and spacing use named properties. → AC-5
- [ ] In development, open and refresh `/dev/design-preview`, then switch through sidebar, navbar, player, and composed shell. Confirm the idle rail, hover and focus overlay, and compact player control work, only one preview mode is active, shared components are used, and the local `dark` preview does not change the saved theme. → AC-6
- [ ] Build for production and open `/dev/design-preview`. Confirm no preview route or navigation entry is registered and production not found behavior remains. → AC-6
- [ ] After a production build, inspect `web/dist/assets` and confirm no `DesignPreview` JavaScript asset is emitted. → AC-6
- [ ] Confirm the desktop settings sidebar and content offset use the fixed 280px width regardless of main rail hover or focus. Confirm settings routes and theme definitions retain their existing behavior. → AC-7

## Commands

- [ ] `cd web && npm run build` → production build succeeds. → AC-6
- [ ] `cd web && npm run test -- --run --coverage.enabled=false src/app/__tests__/router.test.ts src/app/__tests__/AppShell.test.tsx src/app/layout/__tests__/Settings.test.tsx src/app/routes/dev/__tests__/DesignPreview.test.tsx src/features/ui/navigation/__tests__/page-links.test.tsx src/features/ui/navigation/__tests__/sidebar-dimensions.test.js src/features/ui/__tests__/navigation/Sidebar/SidebarLink.test.tsx src/features/music-player/__tests__/components/Index.test.tsx` → focused shell, settings, route, preview, navigation, and player tests pass. → AC-1 through AC-7

## Value-source checks

- [ ] Inspect computed desktop widths: `--sidebar-collapsed-width` and `--default-sidebar-width` resolve to 72px, and the expanded `--sidebar-width` resolves to 280px. → AC-1
- [ ] Open settings and confirm its sidebar and content offset stay at the 280px `--sidebar-width` while the main rail expands and collapses. → AC-7
- [ ] Confirm the main sidebar's top and bottom positions use `--shell-viewport-edge-inset` and span the viewport rather than starting below the navbar. → AC-1, AC-2
- [ ] Resize below and above the existing `md` breakpoint. Confirm the desktop rail is hidden below it and the 72px rail and 72px navbar/content offset appear at and above it. → AC-1, AC-5, AC-7
- [ ] Inspect the sidebar spacing tokens: 16px outer insets, 4px link gap, 2px brand gap, 6px icon gap, 6px vertical and 8px horizontal link padding, 22px icons, and 63px player gap. → AC-2
- [ ] Reload with pointer and focus outside the rail. Confirm the transient expansion starts closed and no preference is written or read from storage. → AC-3
- [ ] Inspect the collapsed links with the accessibility tree. Confirm their accessible names come from the existing labels even while the text is visually hidden. → AC-3
- [ ] Compare the rendered link labels, icons, destinations, and order with `defaultLinks`. → AC-3
- [ ] Visit each link and confirm the active state follows React Router's current location. → AC-3
- [ ] Compare player placement on main, settings, auth, and mobile surfaces. Confirm one player instance remains mounted and playback state survives placement changes. → AC-4, AC-7
- [ ] Inspect the expanded player: current title and playback state, play or pause, settings action, no artwork or progress bar, and a centered vertical volume popover. → AC-4
- [ ] Compare navbar control order and destinations with the existing component, and confirm the desktop brand is in the sidebar while the mobile brand remains in the navbar. → AC-5
- [ ] Confirm the desktop brand uses `/favicon.png` as a decorative mark: it appears by itself while the rail is collapsed and before “Elixer Focus” when hover or keyboard focus expands the sidebar. Confirm the logo link remains accessibly named. → AC-3, AC-5
- [ ] Inspect navbar layout classes and confirm spacing uses its named CSS custom properties rather than new inline layout values. → AC-5
- [ ] Open the development preview and confirm its local theme is `dark` without changing the saved theme preference. → AC-6
- [ ] Refresh `/dev/design-preview` in development, then check the production build and confirm the route and preview asset are absent. → AC-6

## Acceptance-criteria coverage

- AC-1: covered by the fixed rail and overlay widths, and no reflow checks.
- AC-2: covered by named spacing properties, the translucent sidebar surface and backdrop blur, and the transparent player background.
- AC-3: covered by navigation, hover and focus state, accessibility, reload, and independent scrolling checks.
- AC-4: covered by compact player access, card expansion, continuity, controls, and placement checks.
- AC-5: covered by navbar controls, brand placement, and named spacing checks.
- AC-6: covered by development preview, theme persistence, refresh, and production exclusion checks.
- AC-7: covered by the fixed settings sidebar width, independent expanded state, mobile, auth, and production destination checks.
