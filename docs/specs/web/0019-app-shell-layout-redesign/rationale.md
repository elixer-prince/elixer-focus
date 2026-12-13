# 0019 · App shell layout redesign rationale

## Context

The main web layout has a fixed navbar, a full height desktop sidebar, and content offset by the sidebar width. The desktop rail is 320px wide, uses 16px outer insets, and contains the existing shared links. Its width property also sets the navbar left edge and the main content offset. The brand is in the sidebar on desktop and remains in the navbar on mobile.

The player is mounted once in the shared app shell. On the main desktop route it is docked at the bottom of the sidebar. Its compact card has placeholder artwork, track title and playback state, play or pause, a settings menu, no progress bar, and a centered vertical volume popover. The sidebar and player backgrounds are transparent. Mobile navigation and player placement remain separate from this desktop design.

The design preview is for development, not app users or search engines. The default visual review target is `dark`, while shell geometry is shared across themes. Settings routes remain pages. Their possible modal presentation, including direct refresh behavior, is a separate decision.

The existing spec says not to add a collapse control and describes an earlier responsive rail below the navbar. The current shell and the user's later measurements instead establish a fixed width rail at the viewport top. The new choice is a desktop icon only state, with full hiding deferred until the icon only version has been reviewed.

## Options considered

### Option 1: Keep the sidebar expanded

Keep the current full width rail and do not add a toggle. This avoids state and keeps every label and player control visible. (basis: existing sidebar implementation and the original accepted shell spec)

**Pros**:

* No new interaction or shared state is needed.
* The full player and all link labels remain visible.

**Cons**:

* It does not let the user assess the icon only layout they requested.

### Option 2: Toggle the existing sidebar in place

Use the same sidebar and links in expanded and icon only states. One transient state controls the rail width and the matching navbar and content offsets. Hide the player card while collapsed, but keep the player mounted. (basis: shared width in `Default.tsx` and `Navbar/components/Index.tsx`, one mounted player in `AppShell.tsx`, and the user's choice to reset after reload)

**Pros**:

* Keeps one source for links, route state, and player audio.
* Lets the user compare the full and compact rail without changing routes or adding persisted preferences.

**Cons**:

* The sidebar state must be shared with the navbar, content offset, and player placement.
* The stateful player would be especially easy to duplicate or disconnect during the transition.
* Player controls are unavailable while the card is hidden, although playback continues.

### Option 3: Hide the full sidebar

Remove the whole rail from view and require another control to bring navigation back. (basis: the user's earlier interest in full hiding, which they deferred in favor of seeing icon only first)

**Pros**:

* Gives page content the full available width.
* Removes the player card and navigation from the edge.

**Cons**:

* Hides every navigation link and needs a visible reopen control outside the sidebar.
* Goes beyond the selected icon only experiment.

### Option 4: Build a separate compact rail

Render a separate icon rail alongside the expanded sidebar and switch between them. (basis: existing shared navigation definitions and the single shell route layout)

**Pros**:

* Each layout can be tuned independently.
* The expanded sidebar can stay unchanged while the compact view is developed.

**Cons**:

* Duplicates layout and active link behavior that already work in the existing sidebar.
* Creates more risk of the navbar and content offsets falling out of sync.

## Rationale

The existing sidebar, navbar, and player already share the same route structure, so replacing them or drawing a second rail would duplicate behavior. A transient state at the shared app shell can drive the sidebar width and the matching navbar and content offsets. The React composition guidance recommends lifting state when sibling components need the same value. Keeping it in memory matches the user's choice to return to expanded after reload and avoids adding storage for a design experiment. (basis: `AppShell.tsx`, `Default.tsx`, `Navbar/components/Index.tsx`, and `vercel-composition-patterns`)

The icon only state keeps navigation present and reversible, while full hiding would require a reopen control outside the rail. Hiding only the player card preserves the existing single mounted player and its audio. The preview continues to use real shared components and remains development only. (basis: `reference-images/01_layout reference.png`, the current player mount in `AppShell.tsx`, and the user's choice to defer full hiding)

## References

**Project sources**:

* `docs/design.md` (existing visual direction and token source)
* `reference-images/01_layout reference.png` (sidebar reference)
* `web/src/app/layout/AppShell.tsx`, `web/src/app/layout/Default.tsx`, and `web/src/features/ui/navigation/Navbar/components/Index.tsx` (shared shell state and layout surfaces)

**Practices & standards**:

* Lift shared state to a common owner when sibling components need the same value, per `vercel-composition-patterns` (`.junie/skills/vercel-composition-patterns/`)
* Use native button semantics for keyboard activation and accessible naming