# 0029. Sidebar navigation sections

**Date**: 2026-12-25
**Status**: Accepted

## Summary

Group desktop sidebar links under Social, Focus, and Personal so you can find related destinations more easily. Keep headings noninteractive, hide them while the sidebar is collapsed, and do not add links without real destinations.

## Context

At the time of this decision, the desktop sidebar and former mobile drawer rendered the same flat list of seven page links. The current grouped navigation is rendered in the desktop sidebar, which scrolls vertically and can collapse to an icon rail. As the navigation grows, a flat list gives you no visual separation between social pages, focus, and personal pages.

The current routes include Home, Live, Timer, Journal, Brain dump, Calendar, and Profile. There is no Friends or Chat route. Existing specifications define the canonical destinations, and the grouped navigation source keeps their desktop assignments in one place.

## Requirements

**User stories**:

- As a user, I want related destinations grouped under clear headings so I can find the kind of page I need without scanning one flat list.

**Acceptance criteria** (the contract, each criterion is IDed and independently checkable):

- **AC-1**: Navigation has noninteractive headings in this order: Social, Focus, Personal. Social contains Home and Live, and reserves Friends for when its route exists. Focus contains Timer. Personal contains Journal, Brain dump, Calendar, and Profile.
- **AC-2**: The desktop sidebar shows the headings, link assignments, and group order from one shared grouped navigation definition.
- **AC-3**: The desktop sidebar shows section headings only while expanded. Its collapsed state remains an icon rail with the existing destinations.
- **AC-4**: Grouping preserves the existing link destinations, active link treatment, and vertical scrolling in the desktop sidebar.
- **AC-5**: Do not show a Friends link until its route exists. Keep Chat and placeholder destinations out of navigation until Chat has a real route and its behavior is designed.

## Options considered

### Option 1: Keep the current flat list

Leave the shared ordered link list unchanged. (basis: current shared navigation definition)

**Pros**:

- Requires no navigation changes and uses the existing shared list.
- Keeps the current vertical footprint as small as possible.

**Cons**:

- Does not distinguish social, focus, and personal destinations as the navigation grows.

### Option 2: Use one shared grouped definition

Represent the links as ordered groups in the shared desktop sidebar source. This updates the existing shared source rather than replacing the navigation system.

**Pros**:

- Keeps the link assignments in one shared definition.
- Gives Timer a clear Focus section without mixing it with personal pages.
- Preserves existing link metadata and the desktop sidebar interaction. (basis: shared link definitions and the sidebar renderer)

**Cons**:

- Headings use additional vertical space, and Focus initially contains only Timer.
- The sidebar needs a focused update to display groups instead of a flat list.

### Option 3: Define groups in separate components

Keep separate copies of the groups so each navigation component can evolve independently.

**Pros**:

- Each component can use its own markup and presentation.

**Cons**:

- The copies can drift in section names, link assignments, or order, contrary to the requirement for a consistent desktop navigation. (basis: the current shared link definition and sidebar tests)

### Option 4: Keep old and grouped definitions during a staged migration

Add grouped data alongside the current flat list, move each renderer over, then remove the old list.

**Pros**:

- Each renderer could be moved and checked separately while the old list remains available.

**Cons**:

- The navigation is a small client side feature with one shared definition, so a temporary second definition and adapter add complexity without a meaningful migration or rollback benefit.

## Decision

**Chosen option**: Option 2: Use one shared grouped definition

Use a single ordered grouped navigation definition for the desktop sidebar. Put Home and Live under Social, Timer under Focus, and Journal, Brain dump, Calendar, and Profile under Personal. Render headings as noninteractive labels, and show them only while the sidebar is expanded. Assign Friends to Social for future use, but do not render a Friends link until a route exists. Do not add Chat or a placeholder destination. (basis: current shared navigation source and sidebar renderer, `router.tsx`, and the agreed section assignments)

## Rationale

The user wants Timer to have a clear Focus destination rather than being mixed with Journal and Brain dump. Three short headings provide that distinction without creating a large navigation taxonomy. A single grouped definition keeps the desktop sidebar assignments consistent and avoids duplicating route metadata. (basis: shared link definitions, the sidebar renderer, and the project’s Skateboard build approach)

Keeping existing route metadata and sidebar interactions intact limits this decision to organization and presentation. Friends and Chat have no current routes, so showing either as a link would imply a destination that does not exist. The scrollable sidebar can accommodate the added headings and future links. (basis: `router.tsx`, `docs/scope/web/scope.md`, and the historical mobile drawer design in spec 0010)

## Feature design

**Data model sketch**:

None. This is a client side navigation organization change. It adds no stored data, route, or persisted state.

**API surface**:

There are no HTTP endpoints or new state transitions. Existing React Router links continue to navigate to their current routes.

**Value sourcing**:

| Action | Value produced or displayed | Source |
| --- | --- | --- |
| Define section headings and assignments | Section names, order, and assigned labels | This decision |
| Render existing page links | Labels, destinations, and icons | Current shared navigation definition and route table in `router.tsx` |
| Render section headings in the sidebar | Shared group order and assignments | The grouped navigation definition in this decision |
| Show desktop section headings | Whether the sidebar is expanded | Existing sidebar layout state used by the desktop renderer |
| Decide whether Friends can be shown | Whether a Friends destination exists | Route definitions in `router.tsx` |
| Keep Chat out of navigation | Chat remains deferred until a real destination and behavior are designed | This decision and the deferred AI scope in `docs/scope/web/scope.md` |

**Key invariants**:

- Each existing navigation link belongs to exactly one section.
- Social, Focus, and Personal remain in that order in the desktop sidebar.
- Section headings are labels, not links or buttons.
- The desktop collapsed state does not show section headings.
- Existing routes and the desktop sidebar interactions remain unchanged.
- Friends is absent until its route exists, and Chat remains absent until its route and behavior are designed.

**Security model**:

This changes navigation presentation only. It adds no data access, permissions, requests, or authentication behavior.

**Critical test scenarios** (each maps to an acceptance criterion in Requirements):

- Confirm the shared group definition has the required order, labels, and assignments, with noninteractive headings; verifies **AC-1** and **AC-2**.
- Confirm the desktop sidebar shows the required group headings and links; verifies **AC-2**.
- Collapse the desktop sidebar and confirm headings are hidden while existing link icons remain; verifies **AC-3**.
- Confirm the desktop sidebar identifies active links, scrolls, and navigates to the existing destinations; verifies **AC-4**.
- Confirm Friends and Chat are not rendered as links while their routes are absent; verifies **AC-5**.

## Build plan

Follow the Skateboard approach by first delivering the smallest usable whole, with the shared groups rendered in the desktop sidebar. Then strengthen the focused navigation coverage.

1. Change the shared navigation definition to ordered groups in the desktop sidebar. Retain existing link labels, icons, and destinations, keep Friends absent until its route exists, and preserve the collapsed sidebar interaction. Satisfies **AC-1**, **AC-2**, **AC-3**, **AC-4**, and **AC-5**.
2. Update focused navigation tests to verify assignments, order, noninteractive headings, desktop collapsed behavior, and the absence of Friends and Chat links until their routes exist. Satisfies **AC-1**, **AC-2**, **AC-3**, **AC-4**, and **AC-5**.

## Consequences

**Positive**:

- Related destinations have clearer groupings in the desktop sidebar.
- Timer has a distinct Focus destination, separate from personal pages.
- One source keeps desktop link assignments consistent.

**Negative / tradeoffs**:

- Section headings take vertical space, and the Focus section initially has one link.
- Link order changes to follow the agreed group order.

**Neutral**:

- No route, stored data, API, or drawer behavior changes.
- The desktop collapsed state remains an icon rail.

## References

**Project sources** (verifiable, in this repo):

- `web/src/features/ui/navigation/Sidebar/Default/constants/links.tsx`, the current shared link labels, icons, and destinations.
- `web/src/features/ui/navigation/Sidebar/Default/components/Index.tsx`, the current consumer of the shared links.
- `web/src/features/ui/navigation/__tests__/page-links.test.tsx`, the current assertions for the desktop link groups and order.
- `web/src/app/router.tsx`, the current route definitions, including the absence of Friends and Chat destinations.
- `AGENTS.md`, the project’s Skateboard build approach.
- `docs/scope/web/scope.md`, the planned Friends work and deferred AI scope.
- `docs/specs/web/0010-mobile-navigation-redesign.md`, the superseded historical mobile drawer design.
- `docs/specs/web/0012-personal-url-structure.md`, the canonical personal routes and prior navigation order.