# Web Workspace Guidance

Follow the repository root `AGENTS.md` for shared project conventions. Read the matching skill guidance before changing React components.
Import shared task, Subtask, timer, and utility logic from `@elixer-focus/shared`; keep browser persistence and coordinator behavior in the web adapters. See [spec 0002](../docs/specs/_root/0002-shared-code-package.md).
Personal pages use `/my/profile`, `/my/journal`, `/my/brain-dump`, and `/my/calendar`. Tasks are managed in the shared drawer, opened with the Tasks button on Home. The legacy `/my/tasks` and `/tasks` paths redirect home and open the drawer, while old profile, journal, and calendar paths redirect to their canonical paths. `/my` redirects to `/my/profile`.
The Timer page is at `/my/timer`; `/timer` redirects there with history replacement.

Routes are declared explicitly in `web/src/app/router.tsx`; file and folder names do not automatically create URLs. Keep route component folders aligned with URL and layout groups when adding or moving pages (for example, `routes/my/` for personal pages and `routes/settings/` for settings). The `routes/(root)/` folder contains the home page, `routes/my/` contains personal pages, and `routes/settings/` contains settings pages. The router assigns their paths and layouts; update `router.tsx` whenever route components move or route paths change, preserving redirects, lazy loading, and missing route behavior.

Feed author identities resolve through `web/src/app/data/demo-profiles.ts`; `/u/:username/profile` is restricted to signed in viewers and shows catalog identity and presence only, separate from the current user's editable `/my/profile`.

Keep profile presence indicators fully opaque during avatar hover; apply hover opacity to the avatar image, not its link or wrapper.

Settings routes stay under the default route. `SettingsDialogShell` uses `backgroundLocation` history state to choose the modal over the captured app route or the existing full page layout for direct visits.

`AppShell` owns the shared `MusicPlayer` across route groups. It derives player placement from the route group and viewport; `SidebarLayoutProvider` owns transient desktop sidebar hover/focus state and mounts once in the shell. The player reads the shared state to determine its expanded layout. The sidebar overlay opens over the page without shifting the navbar or main content. `web/src/app/provider.tsx` mounts `BackgroundLayer` once around the route tree.

The Journal store uses `createIndexedDbStorage()` for its persisted entries and notes. Preserve the existing localStorage migration fallback and `onIssue` reporting when changing the IndexedDB adapter.

Theme application runs through `web/src/hooks/useAppTheme.ts`; normalize missing or invalid stored values to `DEFAULT_THEME` and validate names against the central theme registry.

Mount app wide timer lifecycle hooks, including idle reminders, through `GlobalHooks` in `web/src/app/provider.tsx` so they remain active across routes.

For responsive UI changes, verify the real app at representative widths and inspect text, controls, and horizontal overflow before claiming completion.

[React best practices](../.agents/skills/vercel-react-best-practices/SKILL.md) covers React implementation and performance.

[Composition patterns](../.agents/skills/vercel-composition-patterns/SKILL.md) covers component and state architecture.

[Web design guidelines](../.agents/skills/web-design-guidelines/SKILL.md) covers interface accessibility and review.

## Agent skills

- [embla-carousel-react](../.agents/skills/embla-carousel-react/): `pharbuz/ai-agent-skills`, React carousel structure, controls, events, and drag testing
- Declined: further Agent Skill and MCP discovery for `embla-carousel-react`; its relevant skill is already listed above
- [temporal-date-api](../.agents/skills/temporal-date-api/): `sensei85/skills`, JavaScript Temporal date and time APIs, time zones, and polyfill use
