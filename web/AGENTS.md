# Web Workspace Guidance

Follow the repository root `AGENTS.md` for shared project conventions. Read the matching skill guidance before changing React components.
Import shared task, Subtask, timer, and utility logic from `@elixer-focus/shared`; keep browser persistence and coordinator behavior in the web adapters. See [spec 0002](../docs/specs/_root/0002-shared-code-package.md).
Every shared `Modal` needs an accessible name. Use `title` for its built in visible title, or `ariaLabel` when the visible heading is in the children; `title` takes precedence if both are set.
Persisted Zustand stores that use `createPersistOptions()` must provide a migration handler. Use `simpleMigrate` only when the stored data shape remains compatible.
Personal pages use `/my/profile`, `/my/journal`, `/my/brain-dump`, and `/my/calendar`. The old top level profile, journal, and calendar paths redirect to their canonical paths, `/my` redirects to `/my/profile`, and the legacy `/my/tasks` and `/tasks` paths redirect to `/` with the shared task drawer open.

Routes are declared explicitly in `web/src/app/router.tsx`; file and folder names do not automatically create URLs. Keep route component folders aligned with URL and layout groups when adding or moving pages (for example, `routes/my/` for personal pages and `routes/settings/` for settings). The `routes/(root)/` folder contains the home page, `routes/my/` contains personal pages, and `routes/settings/` contains settings pages. The router assigns their paths and layouts; update `router.tsx` whenever route components move or route paths change, preserving redirects, lazy loading, and missing route behavior.

Mount app wide timer lifecycle hooks, including idle reminders, through `GlobalHooks` in `web/src/app/provider.tsx` so they remain active across routes.

The shared desktop shell mounts the sidebar, navbar, content, and one `MusicPlayer` instance. `SidebarLayoutProvider` owns transient collapse state so the shell offsets and docked player stay in sync; the development preview route is gated from production routing.
Desktop shell widths are 280px expanded and 72px collapsed; the desktop settings sidebar stays 280px when the main rail collapses.

[React best practices](../.agents/skills/vercel-react-best-practices/SKILL.md) covers React implementation and performance.

[Composition patterns](../.agents/skills/vercel-composition-patterns/SKILL.md) covers component and state architecture.

[Web design guidelines](../.agents/skills/web-design-guidelines/SKILL.md) covers interface accessibility and review.

## Agent skills

- [temporal-date-api](../.agents/skills/temporal-date-api/): `sensei85/skills`, JavaScript Temporal date and time APIs, time zones, and polyfill use
