# UI Navigation

## Overview

App navigation: the top navbar, the mobile drawer, and the default and settings sidebars, plus the shared page link definitions that keep desktop and mobile in sync.

## Key files

| File                                                                                             | Owns                                                               |
| ------------------------------------------------------------------------------------------------ | ------------------------------------------------------------------ |
| `Navbar/components/Index.tsx`                                                                    | Top bar: logo, auth action, time, settings link                    |
| `Navbar/components/MobileLinkContainer.tsx`, `HamburgerMenu.tsx`, `MobileNavigationBackdrop.tsx` | Mobile drawer and its backdrop                                     |
| `Navbar/stores/navbar-store.ts`                                                                  | Drawer open state                                                  |
| `Sidebar/Default/constants/links.tsx`                                                            | `defaultLinks`, the main page links                                |
| `Sidebar/Settings/constants/links.tsx`                                                           | `settingsLinks`, the settings page links                           |
| `Sidebar/Settings/components/SettingsMobileNavigation.tsx`                                       | Settings mobile drawer                                             |
| `web/src/app/layout/SidebarLayoutContext.ts`, `web/src/app/layout/SidebarLayoutProvider.tsx`     | Shared desktop sidebar hover/focus state, used by the music player |
| `Sidebar/Link.tsx`, `NavLogo.tsx`                                                                | Shared link and logo                                               |

## Conventions

- Page links come from the shared ordered definitions `defaultLinks` and `settingsLinks`. Add a page link there so the desktop sidebar and the mobile drawer stay in sync.
- Personal pages use the canonical `/my/` paths (`/my/journal`, `/my/brain-dump`, `/my/calendar`, `/my/profile`). Tasks are managed in the shared drawer, opened with the Home Tasks button; legacy `/my/tasks` and `/tasks` paths open that drawer and are not navigation links.
- The Timer link targets `/my/timer`; the legacy `/timer` path redirects there with history replacement.
- The navbar shows `AuthAccountAction` when a user is signed in and `LoginLink` otherwise.
- The navbar Settings action navigates to `/settings/timer` with `backgroundLocation` and `settingsModalDepth` history state so the settings dialog can retain the current app route.
- The desktop sidebar is a fixed 72px rail that opens its 280px navigation panel over page content on hover or keyboard focus, without shifting the navbar or main layout. Read its transient state from `useSidebarLayout()`. `SidebarLayoutProvider` is mounted once by `AppShell`; do not add a separate sidebar state to the navigation store.

## Gotchas

- Z index layering is fixed: the mobile backdrop sits at `z-35`, drawers at `z-40`, and the music player at `z-30`. Keep new navigation elements within that order.
- `MobileNavigationBackdrop` dims the content and locks page scrolling while open, then restores the prior overflow styles. Reuse it for any new drawer rather than reimplementing the scroll lock.

## Related specs

- [0010](../../../../docs/specs/web/0010-mobile-navigation-redesign.md): mobile navigation redesign.
- [0011](../../../../docs/specs/web/0011-settings-page-redesign.md): settings page redesign.
- [0012](../../../../docs/specs/web/0012-personal-url-structure.md): personal URL structure.

_Drafted by /audit from the repo, worth a quick human pass. Edit freely: once a line stops matching this draft, later runs treat it as curated and will flag rather than overwrite it._
