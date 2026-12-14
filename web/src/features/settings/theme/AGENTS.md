# Theme Settings

## Overview

Settings page for picking the app wide color theme and managing custom still or video backgrounds. Built in color themes remain separate from the account synced background collection.

## Key files

| File                          | Owns                                                           |
| ----------------------------- | -------------------------------------------------------------- |
| `components/Index.tsx`        | Page shell, search filter, and default versus premium grouping |
| `components/ThemeLabel.tsx`   | Selectable radio card that applies the theme on click          |
| `components/ThemePreview.tsx` | Color swatch preview for a theme                               |

## Conventions

- Themes are not hardcoded here. They come from `allThemes` in `web/src/config/themes.ts`, the single source of truth. Add a theme there and in the DaisyUI theme files, and it shows up on this page.
- The page groups themes by `category`: `premium` themes go under Premium, everything else under Default.
- Selecting a card calls `useSetCurrentTheme` from `@/stores/theme`, which persists and applies the theme app wide. The `toast.success` in `Index.tsx` is display only and does not apply anything.
- Keep custom media separate from `allThemes` and `currentTheme`. The background collection and active asset are owned by `@/features/backgrounds` and its sync adapter.
- Search filters themes by label, case insensitive.

## Gotchas

- Theme color transitions use `duration-500` to match the rest of the app. Keep that timing when adding or editing theme UI.

_Drafted by /audit from the repo, worth a quick human pass. Edit freely: once a line stops matching this draft, later runs treat it as curated and will flag rather than overwrite it._
