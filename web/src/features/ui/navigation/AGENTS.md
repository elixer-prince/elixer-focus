# UI Navigation

## Overview

App navigation: the default and settings sidebars, the Settings mobile drawer, and the shared page link definitions.

## Key files

| File                                                                                         | Owns                                                               |
| -------------------------------------------------------------------------------------------- | ------------------------------------------------------------------ |
| `Sidebar/Default/components/Index.tsx`                                                       | Main desktop navigation sidebar                                    |
| `Sidebar/Default/components/SettingsLink.tsx`                                                | Settings entry with dialog background route state                  |
| `Sidebar/Default/constants/links.tsx`                                                        | `defaultLinkSections`, the main page links                         |
| `Sidebar/Settings/constants/links.tsx`                                                       | `settingsLinks`, the settings page links                           |
| `Sidebar/Settings/components/SettingsMobileNavigation.tsx`                                   | Settings mobile drawer                                             |
| `Sidebar/Settings/components/MobileNavigationBackdrop.tsx`, `MobileLink.tsx`                 | Settings drawer backdrop and links                                 |
| `Sidebar/Settings/stores/settings-mobile-navigation-store.ts`                                | Settings mobile drawer open state                                  |
| `web/src/app/layout/SidebarLayoutContext.ts`, `web/src/app/layout/SidebarLayoutProvider.tsx` | Shared desktop sidebar hover/focus state, used by the music player |
| `Sidebar/Link.tsx`, `NavLogo.tsx`                                                            | Shared link and logo                                               |

## Conventions

- The main app shell uses the desktop sidebar without a top navbar. Do not mount a top navbar in the `Default` layout.
- Page links come from the ordered definitions `defaultLinkSections` and `settingsLinks`. Add a settings page link to `settingsLinks` so the desktop sidebar and Settings mobile drawer stay in sync.
- Personal pages use the canonical `/my/` paths (`/my/journal`, `/my/brain-dump`, `/my/calendar`, `/my/profile`). Tasks are managed in the shared drawer; legacy `/my/tasks` and `/tasks` paths open it over Feed and are not navigation links.
- The Timer link targets `/my/timer`; the legacy `/timer` path redirects there with history replacement.
- The desktop sidebar is a fixed 72px rail that opens its 280px navigation panel over page content on hover or keyboard focus, without shifting the main layout. Read its transient state from `useSidebarLayout()`. `SidebarLayoutProvider` is mounted once by `AppShell`; do not add a separate sidebar state to the navigation store.
- Use `lucide-react` for navigation icons; mark decorative icons as `aria-hidden` and match `--sidebar-icon-size`.

## Gotchas

- Z index layering is fixed: the mobile backdrop sits at `z-35`, drawers at `z-40`, and the music player at `z-30`. Keep new navigation elements within that order.
- `MobileNavigationBackdrop` dims the content and locks page scrolling while open, then restores the prior overflow styles. Reuse it for any new drawer rather than reimplementing the scroll lock.

## Related specs

- [0010](../../../../docs/specs/web/0010-mobile-navigation-redesign.md): mobile navigation redesign.
- [0011](../../../../docs/specs/web/0011-settings-page-redesign.md): settings page redesign.
- [0012](../../../../docs/specs/web/0012-personal-url-structure.md): personal URL structure.

## Agent skills

- Declined: lucide-react

_Drafted by /audit from the repo, worth a quick human pass. Edit freely: once a line stops matching this draft, later runs treat it as curated and will flag rather than overwrite it._
