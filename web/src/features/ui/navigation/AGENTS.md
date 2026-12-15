# UI Navigation

## Overview

App navigation: the top navbar, the mobile drawer, and the default and settings sidebars, plus the shared page link definitions that keep desktop and mobile in sync.

## Key files

| File                                                                                             | Owns                                            |
| ------------------------------------------------------------------------------------------------ | ----------------------------------------------- |
| `Navbar/components/Index.tsx`                                                                    | Top bar: logo, auth action, time, settings link |
| `Navbar/components/MobileLinkContainer.tsx`, `HamburgerMenu.tsx`, `MobileNavigationBackdrop.tsx` | Mobile drawer and its backdrop                  |
| `Navbar/stores/navbar-store.ts`                                                                  | Drawer open state                               |
| `Sidebar/Default/constants/links.tsx`                                                            | `defaultLinks`, the main page links             |
| `Sidebar/Settings/constants/links.tsx`                                                           | `settingsLinks`, the settings page links        |
| `Sidebar/Settings/components/SettingsMobileNavigation.tsx`                                       | Settings mobile drawer                          |
| `Sidebar/Link.tsx`, `NavLogo.tsx`                                                                | Shared link and logo                            |

## Conventions

- Page links come from the shared ordered definitions `defaultLinks` and `settingsLinks`. Add a page link there so the desktop sidebar and the mobile drawer stay in sync.
- Personal pages use the canonical `/my/` paths (`/my/journal`, `/my/brain-dump`, `/my/calendar`, `/my/profile`). Task management is a shared drawer on `/` and `/my/calendar`; legacy `/my/tasks` and `/tasks` paths redirect to `/` with the drawer open.
- The desktop sidebar, navbar, and main content share the transient width from `SidebarLayoutProvider`. Keep the docked player hidden during collapse and leave mobile navigation unchanged.
- Keep the desktop main sidebar on a translucent `bg-base-100/80 backdrop-blur-md` surface so custom page backgrounds stay softened behind navigation while text and control contrast stays clear.
- Keep the desktop settings sidebar link spacing, icon sizing, and vertical stack gap aligned with the default sidebar through the shared sidebar layout tokens.
- Keep the brand row left anchored while the main sidebar collapses, so the logo fades out in place without shifting the toggle.
- Use the same 500ms transition duration for the sidebar width, navbar left edge, and main content margin.
- The navbar shows `AuthAccountAction` when a user is signed in and `LoginLink` otherwise.

## Gotchas

- Z index layering is fixed: the mobile backdrop sits at `z-35`, drawers at `z-40`, and the music player at `z-30`. Keep new navigation elements within that order.
- `MobileNavigationBackdrop` dims the content and locks page scrolling while open, then restores the prior overflow styles. Reuse it for any new drawer rather than reimplementing the scroll lock.

## Related specs

- [0010](../../../../docs/specs/web/0010-mobile-navigation-redesign.md): mobile navigation redesign.
- [0011](../../../../docs/specs/web/0011-settings-page-redesign.md): settings page redesign.
- [0012](../../../../docs/specs/web/0012-personal-url-structure.md): personal URL structure.

_Drafted by /audit from the repo, worth a quick human pass. Edit freely: once a line stops matching this draft, later runs treat it as curated and will flag rather than overwrite it._
