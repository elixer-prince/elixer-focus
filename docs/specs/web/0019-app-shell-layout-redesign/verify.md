# Verify: app shell layout redesign · spec 0019 · updated 2026-12-15

_Steps derived from spec 0019 acceptance criteria. `/check verify` runs these; `/test` locks the durable ones._

## UI / manual

- [ ] Check narrow, typical, and wide desktop sizes. Confirm the expanded rail is 280px wide, spans the viewport height, and shares its active width with the navbar and main content offset. → AC-1
- [ ] Compare the named inset, link, icon, and player spacing properties with the approved values. Confirm the sidebar uses `bg-base-100/80 backdrop-blur-md` and keeps text and controls clear over custom page backgrounds, the player background remains transparent, and review colors in `dark`. → AC-2
- [ ] At the existing `md` breakpoint and above, toggle to the 72px icon only state and back. Confirm the wordmark and link labels are visually hidden only while collapsed, the native button has the correct accessible name in each state, keyboard activation works, and link labels appear on hover or keyboard focus. → AC-1, AC-3
- [ ] Navigate within the app while collapsed, then reload. Confirm the state remains during navigation and resets to expanded after reload. → AC-3
- [ ] Confirm all five links retain their labels, icons, destinations, order, and active state. On a short desktop viewport, confirm the links scroll independently. → AC-3
- [ ] Start playback, collapse the rail, and confirm the card is hidden while the same player remains mounted and audio continues. Expand it and confirm the approved track details, play or pause, settings menu, hidden progress, and centered vertical volume popover. → AC-4
- [ ] Navigate among the main app, settings, and auth routes. Confirm the player floats on settings and auth, and mobile navigation and player placement remain unchanged. → AC-4, AC-7
- [ ] Compare navbar controls, order, routes, and behavior with the current version. Confirm the brand is in the desktop sidebar and remains in the mobile navbar, with layout and spacing from named properties. → AC-5
- [ ] In development, open and refresh `/dev/design-preview`, then switch through sidebar, navbar, player, and composed shell. Confirm both sidebar states work, only one preview mode is active, shared components are used, and the local `dark` preview does not change the saved theme. → AC-6
- [ ] Build for production and open `/dev/design-preview`. Confirm no preview route or navigation entry is registered and production not found behavior remains. → AC-6
- [ ] After a production build, inspect `web/dist/assets` and confirm no `DesignPreview` JavaScript asset is emitted. → AC-6
- [ ] Confirm the desktop settings sidebar and content offset use the shared fixed 280px width, and remain expanded when the main rail is collapsed. Confirm existing production route destinations and theme definitions still behave as before. → AC-7

## Commands

- [ ] `cd web && npm run build` → production build succeeds. → AC-6
- [ ] `cd web && npm run test -- --run --coverage.enabled=false src/app/__tests__/router.test.ts src/app/__tests__/AppShell.test.tsx src/app/layout/__tests__/Settings.test.tsx src/app/routes/dev/__tests__/DesignPreview.test.tsx src/features/ui/navigation/__tests__/page-links.test.tsx src/features/ui/navigation/__tests__/sidebar-dimensions.test.js src/features/ui/__tests__/navigation/Sidebar/SidebarLink.test.tsx src/features/music-player/__tests__/components/Index.test.tsx` → focused shell, settings, route, preview, navigation, and player tests pass. → AC-1 through AC-7

## Acceptance-criteria coverage

- AC-1: covered by expanded and icon only widths and shared alignment checks.
- AC-2: covered by named spacing properties, the translucent sidebar surface and backdrop blur, and the transparent player background.
- AC-3: covered by navigation, toggle, active state, accessibility, reload, and independent scrolling checks.
- AC-4: covered by player continuity, hidden card, controls, and placement checks.
- AC-5: covered by navbar controls, brand placement, and named spacing checks.
- AC-6: covered by development preview, theme persistence, refresh, and production exclusion checks.
- AC-7: covered by the fixed settings sidebar width, independent expanded state, mobile, auth, and production destination checks.
