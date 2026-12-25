# 0019 · App shell layout redesign rationale

## Context

The main web layout has a fixed navbar, a full height desktop sidebar, and main content. The existing sidebar is 280px wide, and its width also sets the navbar left edge and main content offset. The app already defines a 72px collapsed rail width and keeps navigation, music, and the navbar in the shared shell.

The 280px panel width stays compact, while the 72px rail gives the page more usable width. These are existing layout values, not new user preferences or stored settings.

The settings sidebar also uses a fixed 280px width. It remains unchanged and independent of the main rail's hover state.

The player is mounted once in the shared app shell. On the main desktop route it is docked at the bottom of the sidebar. The existing card has the track title and playback state, play or pause, a settings menu, no artwork or progress bar, and a centered vertical volume popover. The user wants this player to remain reachable when the rail is collapsed, rather than disappear. Mobile navigation and player placement remain separate from this desktop design.

The design preview is for development, not app users or search engines. The default visual review target is `dark`, while shell geometry is shared across themes. Settings routes remain pages. Their possible modal presentation, including direct refresh behavior, is a separate decision.

The desktop rail stays fixed while the sidebar expands over the page on pointer hover or keyboard focus. The compact player control remains available while the rail is collapsed, and the full player card follows the same shared sidebar state.

## Options considered

### Option 1: Keep the current toggle

Keep the current width changing toggle, so the sidebar, navbar, and main content move together. Hide the player card while the rail is collapsed.

**Pros**:

- The behavior is already built and users can choose the width.
- The expanded sidebar keeps all labels and player controls visible.

**Cons**:

- It keeps the layout shift and hides the player controls while collapsed.

### Option 2: Fix the existing sidebar in place

Keep one sidebar and render links from the shared `defaultLinks` definition. Use a fixed 72px rail and open the 280px navigation panel over page content on hover or keyboard focus. Keep a compact player control in the rail and show the existing full player card whenever the shared sidebar state is expanded.

**Pros**:

- Keeps page width stable while using shared route and link definitions and preserving the single player instance.
- Supports pointer and keyboard access without adding a stored preference or explicit toggle.

**Cons**:

- The open panel and player card cover part of the underlying page.
- Hover and focus behavior needs care so the overlay stays open during interaction.

### Option 3: Replace with a separate overlay using a strangler path

Build a separate overlay and compact rail alongside the current sidebar, validate the new version, then retire the old implementation.

**Pros**:

- Provides a gradual path to compare the new interaction with the old shell.
- Keeps a fallback during the transition.

**Cons**:

- Duplicates navigation and shell behavior during the transition.
- Adds coordination and cleanup for a small presentation change.

### Option 4: Replace the sidebar directly

Replace the existing sidebar with a new overlay component and rewire the shell around it.

**Pros**:

- Allows the new component to be designed without preserving current implementation details.
- Removes the old width changing state once the replacement is complete.

**Cons**:

- Rewrites working navigation and creates more integration risk than a focused update.
- Requires extra testing for behavior that can be changed within the existing shell.

## Rationale

The existing sidebar, navbar, and player already share the same route structure, so replacing them or drawing a second rail would duplicate behavior. Expanding the current navigation over content changes only the visual panel width; the navbar and main content keep the 72px rail offset. The shell renders `defaultLinks` as configured, so later route additions such as the personal Timer page do not require another shell implementation.

The rail is the default state after a reload and opens temporarily while the pointer or keyboard focus is inside it. The compact play or pause control keeps the player usable when its full card is not open; the shared sidebar state also determines when the full card appears. Revealing the existing card instead of mounting another player preserves the provider, store state, and audio playback. The preview continues to use real shared components and remains development only.

The full player card keeps its established composition without artwork. This design changes when the card is visible, not what the established player controls do.

For the sidebar surface, keep the translucent theme surface with backdrop blur. Custom page backgrounds can otherwise compete with navigation text and controls; softening the overlay keeps it distinct while preserving the page's visual context. Keep the player card transparent because it remains a separate element, not part of the navigation surface.
