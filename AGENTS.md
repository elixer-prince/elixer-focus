# AGENTS.md

This file provides guidance to agents when working with code in this repository.

## Project Structure

This is a monorepo with 4 applications and a shared TypeScript package:

- `web/` - React 19 + Vite web app (primary focus)
- `desktop/` - Electron desktop shell for the existing web renderer
- `app/` - Expo (React Native) mobile app
- `backend/` - Laravel 13 PHP API
- `packages/shared/` - platform neutral task, timer, and utility code

## Stack

- **Language / Runtime**: TypeScript, Node.js, and PHP 8.3 or later
- **Frameworks**: React 19 with Vite, Expo with React Native, and Laravel 13
- **Key dependencies**: React Router, Zustand, FullCalendar, Laravel Sanctum
- **Package manager**: npm workspaces for JavaScript and Composer for PHP

## Build approach

Skateboard (MVP first; ship the thinnest usable whole, then grow).

## Commands (Non-Standard)

### Root (Monorepo)

```bash
npm run lint            # Lint web, app, and shared package
npm run lint:web        # Lint web only
npm run lint:app        # Lint app only
npm run lint:shared     # Lint shared package only
npm run typecheck       # Type-check web, app, and shared package
npm run typecheck:web   # Type-check web with a forced project build
npm run typecheck:app   # Type-check app
npm run typecheck:shared # Type-check shared package only
npm run test            # Run shared package and web tests
npm run test:shared     # Run shared package tests only
npm run test:web        # Run web tests only
npm run test:backend    # Run backend tests
npm run desktop:dev     # Run the Vite renderer and Electron shell
npm run desktop:build   # Build desktop main process and renderer; requires VITE_BASE_API_URL
npm run desktop:test    # Run Electron main process and protocol tests
npm run desktop:package:linux # Build the Linux AppImage; requires VITE_BASE_API_URL
npm run desktop:test:e2e # Run packaged Electron smoke tests after packaging
npm run format          # Prettier write all files
npm run format:check    # Prettier check all files
```

### Web App

```bash
cd web && npm run test        # Run all tests with vitest
cd web && npm run test -- --run  # Single test run (no watch)
cd web && npm run coverage     # Generate HTML coverage report
cd web && npm run lint         # ESLint check
cd web && npm run format       # Prettier write
cd web && npm run format:check # Prettier check
cd web && npx playwright test  # Run E2E tests with Playwright
cd web && npm run build        # Full build with forced type check (tsc -b --force)
```

### Backend

```bash
cd backend && composer test   # Runs phpunit with config:clear
cd backend && composer dev     # Runs 4 services: artisan serve, queue, logs, vite
```

### App (Expo)

```bash
cd app && npm run start        # Start Expo
cd app && npm run android      # Run on Android
cd app && npm run ios          # Run on iOS
cd app && npm run web           # Run web version
cd app && npm run test         # Run app tests with Jest
```

## Critical Patterns

- **Path Aliases**: Both `web/` and `app/` use `@/*` alias. In web, `@/*` maps to `web/src/*`. In app, `@/*` maps to `app/*`.
- **Co-located Tests**: Test files in `web/src/features/*/` are in `__tests__/` subdirectories next to source files (not separate test folder)
- **Shared UI Primitives**: Typed React wrappers for Button, Input, Badge, Spinner, Skeleton, and ErrorBoundary at `web/src/components/ui/`. Import from the barrel `@/components/ui`. All use `forwardRef` and `displayName`. Input uses `inputSize` prop instead of `size` to avoid conflict with native `InputHTMLAttributes.size`. Skeleton uses `animate-pulse` with `role="status"` for accessible loading placeholders. ErrorBoundary is a class component that catches render errors with a fallback UI showing refresh and go-home actions. Spec [0002](docs/specs/web/0002-shared-ui-primitives.md).
- **Input accessibility**: The shared `Input` links `helperText` with `aria-describedby`, reports `error` through `aria-invalid`, and preserves caller-supplied ARIA descriptions.
- **Confirmation dialogs**: `useConfirm()` from `@/components/confirm/useConfirm` returns a promise for yes or no prompts; `ConfirmProvider` (mounted inside `CountdownProvider` in `app/provider.tsx`) renders the shared `Modal` style with a ghost cancel and a primary action. Use it instead of `window.confirm` for any confirmation.
- **Error Handling**: Global `ErrorBoundary` wraps all three route groups in `router.tsx`. API errors are handled by an axios interceptor in `web/src/config/axios.ts` that shows contextual toasts (401 session expired, server errors, network errors). Components can use the `useErrorToast` hook from `web/src/hooks/useErrorToast.ts` for unified error display via react-hot-toast.
- **TailwindCSS v4**: Uses `@import "tailwindcss"` in CSS, NOT `@tailwind` directives
- **Zustand Stores**: Use `persist` middleware with `createPersistOptions()` from `@/stores/persist-config`; import stores from the central barrel `@/stores`. Stores with nested array state (tasks, session history, journal) use `immer` middleware for direct draft mutations.
- **Shared TypeScript package**: Import portable task, timer, and utility logic from `@elixer-focus/shared/tasks`, `@elixer-focus/shared/timer`, and `@elixer-focus/shared/utils`. Keep platform persistence and coordination in app adapters. Spec [0002](docs/specs/_root/0002-shared-code-package.md).
- **Markdown Editor**: The Journal uses `@atomic-editor/editor` (CodeMirror 6) with Obsidian-style inline live preview. Content is stored as Markdown strings via `onMarkdownChange` callback. Use `documentId` prop to force remount when switching dates. Import CSS: `import "@atomic-editor/editor/styles.css"`. Spec [0003](docs/specs/web/0003-journal.md).
- **Focus streaks**: Profile and Journal use `calculateFocusSessionStreak()` from `web/src/utils/streak.ts`. Streaks count consecutive local calendar days with at least one Focus session, anchored on today (or yesterday when today has no session yet), and reset to zero when the most recent Focus day is older than yesterday.
- **Calendar**: The Journal uses react-day-picker v10 with a custom `MonthCaption` component for navigation arrows flanking the month name. Use `hideNavigation` prop and `useDayPicker()` hook for navigation. Import `subMonths`/`addMonths` from `date-fns`.
- **Charts**: The Journal uses Chart.js v4 with `react-chartjs-2` for bar charts. Register scales and elements via `Chart.register()`. Use CSS variable colors (e.g., `var(--bc)`) for theme-aware styling.
- **Session Reflection Trigger**: The session history store exposes `lastCompletedSession` (set by `addSession()`) and `clearLastCompletedSession()`. The `SessionReflectionModal` component in the layout files subscribes via `useLastCompletedSession()` and opens the reflection modal automatically on every page. The flag is cleared when the modal closes.
- **Cross tab timer coordination**: Route timer and reflection commands through `dispatchTimerCommand()` in `web/src/features/countdown-timer/services/timer-coordinator.ts`. The coordinator acquires a Web Lock, persists state before broadcasting through `BroadcastChannel`, and falls back to one tab when either API is unavailable. Spec [0005](docs/specs/web/0005-idle-session-overrun/index.md).
- **Idle reminders and distraction logs**: The web only reminder uses coordinator progress per open idle interval. It counts visible and hidden awake time, excluding planned sleep for the interval's start date. The persistent app wide prompt stays until a reason is saved, Focus starts, or it is dismissed. When a due reminder is hidden, make at most one generic notification attempt using permission requested through Start Focus; send nothing after all app tabs close. Progress and reason records stay local and outside account sync.
- **Account data sync**: Signed in data syncs through `POST /api/sync` with client UUIDs and client `updatedAt` timestamps (last write wins; the server never overrides them). Web coordination lives in `web/src/features/sync/services/sync-coordinator.ts` (Web Lock plus BroadcastChannel leader, debounced outbox, pull on focus and a 10 second interval); the mobile mirror is `app/services/sync/`; the merge engine is `backend/app/Services/SyncService.php`. Adapter `apply` must preserve wire timestamps atomically. Spec [0006](docs/specs/_root/0006-account-data-sync/index.md).
- **Mobile Navigation Drawers**: Main and settings mobile drawers share `MobileNavigationBackdrop` at `web/src/features/ui/navigation/Navbar/components/MobileNavigationBackdrop.tsx`. It dims content and locks page scrolling while open, then restores prior overflow styles. Keep the backdrop at `z-[35]`, drawers at `z-40`, and the music player at `z-30`.
- **Timer cycle setting**: Keep `sessionCountLimit` in the persisted session store (default 4, valid values 1 to 8). Save changes through `dispatchTimerCommand()` so the active coordinator applies and broadcasts them. Spec [0006](docs/specs/web/0006-focus-sessions-before-long-break.md).
- **Adaptive timer mode**: `timerMode` (`pomodoro`, `adaptive`, or `stopwatch`, default `pomodoro`) and `adaptiveBreakRatio` (0.25 to 0.3333, default one third) live in the shared timer slice and the persisted session store. Mode, ratio, and `end-focus` changes route through `dispatchTimerCommand()`. The proportional Adaptive break uses `adaptiveBreakOverride` on the countdown store (minutes, persisted and broadcast in the coordinator snapshot), applied by the next Short Break reset and kept for that whole session until the timer leaves Short Break; Adaptive never runs the long break cycle. Spec [0017](docs/specs/web/0017-adaptive-timer-mode.md).
- **Design System**: Documented in [docs/design.md](docs/design.md) — theme system, layout structure, shared UI primitives, feature directory structure, CSS conventions, and more.
- **Theme System**: Themes located in `web/src/app/themes/` with DaisyUI themes in `default/daisyui/`. Central theme registry in `web/src/config/themes.ts` exports `allThemes` (array of ThemeInfo with value, label, and category) and `validThemeNames` (Set). Import from there instead of hardcoding theme lists.
- **FOUC Prevention**: `index.html` inline CSS hides the body (`opacity: 0`) until React startup effects restore the timer and set the theme, then `provider.tsx` adds the `app-ready` class. Theme is set synchronously via `useLayoutEffect` in `useAppTheme.ts` (not `useEffect`). An inline script in `<head>` reads the stored theme from localStorage before CSS loads.
- **Theme Transitions**: All theme-related color transitions use `duration-500` (500ms) across layout areas. Timer animations retain `duration-1000`.
- **API Client**: Axios instance in `web/src/config/axios.ts` uses same-origin `/api` requests with Sanctum bearer tokens for browser auth. The browser does not use session cookies or CSRF; non-browser clients use the same bearer API.
- **API Response Envelope**: Every API response uses a consistent JSON envelope with `success`, `data`, and `message` fields. The Laravel backend provides an `ApiResponse` trait at `backend/app/Http/Controllers/ApiResponse.php` with `success()`, `error()`, and `paginated()` methods. The frontend defines matching TypeScript types at `web/src/types/api.ts`: `ApiResponse<T>`, `ApiErrorResponse`, and `PaginatedResponse<T>`. The Axios interceptor rejects responses where `success` is `false` and types error messages via `ApiErrorResponse`. Spec [0001](docs/specs/_root/0001-api-response-envelope.md).
- **Production Database**: Laravel runtime traffic reads its PostgreSQL URL from `DB_URL`; hosted runtime URLs use Neon’s pooled endpoint. Migrations use the separate direct `DB_MIGRATION_URL` connection. Both require `sslmode=require`; keep both URLs private to the backend and preserve SQLite for local development and tests. Spec [0003](docs/specs/_root/0003-production-database/index.md).
- **Testing Setup**: `web/src/testing/setup.ts` includes ResizeObserver and `window.scrollTo` mocks (required for component tests)
- **Mock Refs in Tests**: When mocking React refs in TypeScript tests, always annotate the mock ref type explicitly (e.g., `{ current: null as YTPlayer | null }` or `{ current: null as HTMLDivElement | null }`). Without explicit typing, TypeScript infers `{ current: null }` as type `null`, which rejects any later assignment of non-null values. When mocking context providers, ensure all properties defined in the context type are present in the mock value.
- **Markdown Editor in Tests**: Mock `@atomic-editor/editor` in component tests. The editor is a controlled component; pass `markdownSource` and `onMarkdownChange` as controlled props. Test the component shell, not editor internals.
- **Drag and Drop**: Uses `@dnd-kit/react` v9 with `@dnd-kit/helpers`. Import event types from `@dnd-kit/dom` (not `@dnd-kit/abstract`) and use `Parameters<DragOverEvent>[0]` / `Parameters<DragEndEvent>[0]` for handler signatures. Task reordering uses the `groupByCategory` + `move` + `flattenTasks` pattern in `web/src/features/tasks/components/TaskDrawer/Index.tsx`; Home opens the shared drawer and does not render task cards. `handleDragOver` must return early when `previewTasksRef.current` is null, or a late dragover after a canceled dragend resurrects a stale preview that masks the store. Task tests capture the `DragDropProvider` handler props in the `vi.mock` to drive drag start, over, and end without a real pointer.
- **E2E Testing**: Playwright runs against `localhost:5173` with Firefox browser. Config in `web/playwright.config.ts`. E2E tests in `web/e2e/` are excluded from Vitest via `vite.config.ts`. On CI, `page.evaluate()` requires `page.goto("/")` before accessing localStorage in Firefox. For pointer drags, `boundingBox()` returns document relative coordinates while `page.mouse` uses viewport coordinates, and the page can still be scrolling after input fills, so press the handle with `locator.hover()` (it waits for a stable box) and aim the drop with `getBoundingClientRect()` centers.
- **ESLint project service**: Add each new `web/e2e/*.spec.ts` file to `allowDefaultProject` in `web/eslint.config.js` so it receives type aware linting.
- **Background Timer Behavior**: Do not add a Web Audio oscillator to keep the timer tab awake. Browser policies can throttle or suspend background pages regardless of an audio graph, and earlier oscillator experiments caused audible noise without establishing reliable wakefulness. The timer restores from its saved end time when active again, but exact alerts while backgrounded are not guaranteed.
- **Desktop Notifications**: The countdown timer sends OS-level notifications when it ends via the Web Notification API (`useNotification` hook). Permission is requested on timer start. The notification title and body include the session type (e.g., "Focus", "Short Break", "Long Break") via the `sessionType` parameter. The `tag` option deduplicates notifications, and `onclick` focuses the window. A `NotificationStatus` component shows warnings when notifications are disabled and error messages when they fail. OS-specific settings instructions are provided by `getNotificationSettingsInstruction()` in `web/src/utils/browser.ts`.
- **Focus Ring Pulse**: The countdown timer focus ring pulses via a CSS `@keyframes` animation (`focus-ring-pulse` in `index.css`) while the timer runs. A `.focus-ring-glow` wrapper `div` in `FocusRing/Index.tsx` owns the glow: it conditionally applies the `focus-ring-pulse` class and omits the inline `filter` style when pulsing so the animation can take over. In Stopwatch mode the ring is always lit with a static `0.4rem` glow (the pulse peak) and pulses only while running; countdown modes keep the faint `0.25rem` glow whenever they are not pulsing. Only the colored elements (`ColouredArc`, `EndDot`, or the `BackgroundTrack` in Stopwatch mode) sit inside the glow wrapper; the dim track renders in a separate unfiltered svg so it does not blur. The glow must stay on an HTML wrapper, not the `<svg>` or its inner `<circle>` elements: Safari does not paint CSS `filter` on inner SVG elements, and on the outer `<svg>` the drop shadow follows the square viewport box instead of the ring shape.

## Code Style

- Tab width: 2 spaces
- TypeScript strict mode enabled
- ESLint: react-hooks + react-refresh plugins, plus no-console (warn), no-duplicate-imports (error), unused-vars with underscore ignore pattern
- Prettier with tailwindcss plugin (root config at `.prettierrc.json`, app config at `app/.prettierrc.json`)
- Commit messages: conventional commit format (enforced by husky + commitlint)
- When a bug fix or feature is tied to a supplied GitHub issue, include a `Refs: #<issue-number>` footer in its commit message. If none is supplied, omit the footer or ask whether an issue should be linked; never guess an issue ID.
- Pre-commit hook runs `lint-staged` (Prettier on staged files only)

## Gotchas

- Backend tests use in-memory SQLite (configured in phpunit.xml)
- Web vitest requires globals: true and jsdom environment
- E2E tests in `web/e2e/` are excluded from Vitest; run them with `npx playwright test`
- Playwright e2e tests run on GitHub Actions (Ubuntu) via `.github/workflows/playwright.yaml` on push to main/alpha/beta
- **Lint and TypeScript CI** runs on push and PR via `.github/workflows/lint-typecheck.yaml` on main/alpha/beta, linting web and app, type checking both apps, and checking Prettier format
- **Local TypeScript checks before push**: `.husky/pre-push` runs `npm run typecheck` and blocks a push if either app has type errors
- **Local Playwright setup**: E2E tests use Firefox. After installing web dependencies, install the browser with `cd web && npx playwright install firefox`; on Linux, also install any system libraries reported as missing when launching Firefox. CI installs browsers and dependencies on Ubuntu.
- **TypeScript incremental build cache hides errors** — `tsc -b` uses `.tsbuildinfo` cache files and may skip type-checking files it considers unchanged. The build script uses `tsc -b --force` to always check all files. If you run `tsc -b` without `--force` locally, you may miss type errors that Vercel catches on fresh builds.
- **Mock type assertions in tests** — When mocking DOM types like `HTMLDialogElement` in tests, use `as unknown as Type` instead of `as Type` to satisfy strict TypeScript checking. Follow the pattern in `web/src/testing/setup.ts` and existing test files.
- **HTMLDialogElement mocks in tests** — jsdom does not support `showModal()` or `close()` on `<dialog>` elements. Mocks are provided in `web/src/testing/setup.ts`; components using native dialog methods will work in tests without additional setup.
- **ScrollRestoration requires a data router**: the three web layouts (`Default`, `Auth`, `Settings`) render React Router's `<ScrollRestoration />`, which scrolls to top on new navigations and restores the saved position on back and forward. It throws `useMatches must be used within a data router` under `MemoryRouter`/`Routes`, so tests that render a layout must use `createMemoryRouter` + `RouterProvider`.
- Laravel backend requires `composer install` and `php artisan key:generate` before first run
- App uses expo-router with file-based routing in `app/app/` directory

## Agent skills

Workflow skills (the project pipeline, run in order):

- [scope](.agents/skills/scope/): jsmastery-pro/skills, turn a product idea into a living coarse scope in docs/scope/
- [architect](.agents/skills/architect/): jsmastery-pro/skills, technical decisions and build specs in docs/specs/
- [develop](.agents/skills/develop/): jsmastery-pro/skills, build a feature, UI, or backend slice from an approved spec
- [test](.agents/skills/test/): jsmastery-pro/skills, write a test suite for code just built or changed
- [check](.agents/skills/check/): jsmastery-pro/skills, verify behavior against the spec and run senior code review before merge
- [debug](.agents/skills/debug/): jsmastery-pro/skills, reproduce, localize, and fix a bug's root cause with a minimal fix
- [document](.agents/skills/document/): jsmastery-pro/skills, human facing prose for a change: PR, changelog, release note, postmortem
- [sync](.agents/skills/sync/): jsmastery-pro/skills, keep AGENTS.md, scope, and specs current after a change lands
- [audit](.agents/skills/audit/): jsmastery-pro/skills, bootstrap or gap fill the AGENTS.md context files every other skill reads

Tooling and platform skills:

- [playwright-cli](.agents/skills/playwright-cli/): microsoft/playwright-cli, Playwright CLI conventions and best practices
- [playwright-dev](.agents/skills/playwright-dev/): microsoft/playwright, Playwright development internals
- [playwright-best-practices](.agents/skills/playwright-best-practices/): currents-dev/playwright-best-practices-skill, E2E testing best practices
- [vercel-react-best-practices](.agents/skills/vercel-react-best-practices/): vercel-labs/agent-skills, React performance and implementation guidance
- [vercel-composition-patterns](.agents/skills/vercel-composition-patterns/): vercel-labs/agent-skills, reusable React composition patterns
- [ui-forager](.agents/skills/ui-forager/): helix98/ui-forager-skill, component discovery and adaptation for interface work
- [figcraft](.agents/skills/figcraft/): `midasmatterhorn/artcraft-skills`, FigCraft automation and MCP guidance (Snyk reported high risk; review before use)
- [figcraft-implement-design](.agents/skills/figcraft-implement-design/): `divikwu/figcraft`, Figma design to UI implementation guidance (Socket flagged a critical anomaly; review before use)
- [figcraft-apply-everywhere](.agents/skills/figcraft-apply-everywhere/): `NourEldinShobier/figcraft-plugin`, apply a reviewed design change across repeated screens or files
- [figcraft-audit-design](.agents/skills/figcraft-audit-design/): `NourEldinShobier/figcraft-plugin`, check design tokens, contrast, accessibility, and layout issues
- [figcraft-code-connect](.agents/skills/figcraft-code-connect/): `NourEldinShobier/figcraft-plugin`, link design components to their implementing code components
- [figcraft-copy-and-i18n](.agents/skills/figcraft-copy-and-i18n/): `NourEldinShobier/figcraft-plugin`, export, translate, and fit design copy
- [figcraft-design-to-code](.agents/skills/figcraft-design-to-code/): `NourEldinShobier/figcraft-plugin`, implement FigCraft frames using project components and tokens
- [figcraft-diagram](.agents/skills/figcraft-diagram/): `NourEldinShobier/figcraft-plugin`, create flowcharts and architecture diagrams in FigCraft
- [figcraft-export-assets](.agents/skills/figcraft-export-assets/): `NourEldinShobier/figcraft-plugin`, export design assets, screenshots, and tokens
- [figcraft-files](.agents/skills/figcraft-files/): `NourEldinShobier/figcraft-plugin`, manage FigCraft documents, revisions, and checkpoints
- [figcraft-generate-design](.agents/skills/figcraft-generate-design/): `NourEldinShobier/figcraft-plugin`, create screens from descriptions or code using shared styles
- [figcraft-generate-library](.agents/skills/figcraft-generate-library/): `NourEldinShobier/figcraft-plugin`, build reusable design tokens, styles, and components
- [figcraft-import-html](.agents/skills/figcraft-import-html/): `NourEldinShobier/figcraft-plugin`, convert static HTML and CSS into editable FigCraft layers
- [figcraft-motion](.agents/skills/figcraft-motion/): `NourEldinShobier/figcraft-plugin`, translate prototype transitions into code motion behavior
- [figcraft-native-code](.agents/skills/figcraft-native-code/): `NourEldinShobier/figcraft-plugin`, convert designs to and from SwiftUI, Compose, Flutter, or ArkUI
- [figcraft-scripting](.agents/skills/figcraft-scripting/): `NourEldinShobier/figcraft-plugin`, run guarded Rhai scripts for repeatable bulk edits
- [web-design-guidelines](.agents/skills/web-design-guidelines/): vercel-labs/agent-skills, web interface and accessibility review guidance
- [vercel-react-native-skills](.agents/skills/vercel-react-native-skills/): boostbrothers/agent-skills-fe, React Native and Expo implementation guidance
- [neon-postgres](.agents/skills/neon-postgres/): neondatabase/agent-skills, Neon PostgreSQL connections, branches, and recovery
- [postgres-best-practices](.agents/skills/postgres-best-practices/): neondatabase/postgres-skills, PostgreSQL schema, migrations, security, and performance
- [laravel-best-practices](.agents/skills/laravel-best-practices/): laravel/boost, Laravel configuration, migrations, security, and backend practices
- [laravel-sanctum-api-auth](.agents/skills/laravel-sanctum-api-auth/): neuraliq/laravel-sanctum-api-auth, Laravel Sanctum token and SPA authentication
- [jest](.agents/skills/jest/): mindrally/skills, Jest testing conventions and patterns for unit tests
- [jest-react-testing](.agents/skills/jest-react-testing/): manutej/luxor-claude-marketplace, Jest and React Testing Library conventions
- [vitest](.agents/skills/vitest/): `antfu/skills`, Vitest configuration, APIs, mocking, and coverage guidance
- [react-native-testing](.agents/skills/react-native-testing/): callstack/react-native-testing-library, React Native Testing Library conventions
- [javascript-testing-patterns](.agents/skills/javascript-testing-patterns/): wshobson/agents, JavaScript testing patterns and best practices

MCP servers: Expo MCP (recommended)
MCP servers: Neon MCP (recommended)
MCP servers: Laravel Boost (recommended)
MCP servers: FigCraft MCP (connected)
MCP servers: Vitest MCP (recommended)
Declined: @semantic-release/exec
Declined: Electron MCP

Installing skills: always name one skill per command, `npx skills add <owner>/<repo> --skill <name> -y`. A bare `npx skills add <owner>/<repo>` installs every skill in that repo, which once flooded `.agents/skills/` with hundreds of unrelated skills and removed curated ones. Verify with `npx skills list` afterwards; `skills-lock.json` should gain exactly one entry per install.

## Context files

- [web/src/features/sleep-schedule/AGENTS.md](web/src/features/sleep-schedule/AGENTS.md): Sleep Schedule settings, records, calculations, migration, and coordination conventions.
- [web/src/features/settings/calendar/AGENTS.md](web/src/features/settings/calendar/AGENTS.md): Calendar settings, week start preference, and Sleep Schedule composition.
- [web/src/features/calendar/AGENTS.md](web/src/features/calendar/AGENTS.md): Calendar planning, recurrence, and persistence conventions.
- [web/src/features/tasks/AGENTS.md](web/src/features/tasks/AGENTS.md): Shared task drawer, nested subtasks, due dates, and completion archive conventions.
- [web/src/features/brain-dump/AGENTS.md](web/src/features/brain-dump/AGENTS.md): Brain dump capture, local persistence, search, editing, and cross tab coordination.
- [web/src/features/music-player/AGENTS.md](web/src/features/music-player/AGENTS.md): Music player store versioning, default song merging, and YouTube autoplay handling.
- [web/src/features/settings/theme/AGENTS.md](web/src/features/settings/theme/AGENTS.md): Theme settings page, theme registry source, and selection behavior.
- [web/src/features/backgrounds/AGENTS.md](web/src/features/backgrounds/AGENTS.md): Custom background uploads, metadata sync, signed URL rendering, and privacy boundaries.
- [web/src/features/settings/time-format/AGENTS.md](web/src/features/settings/time-format/AGENTS.md): Time format preference, persistence, and display behavior.
- [web/src/features/settings/timer/AGENTS.md](web/src/features/settings/timer/AGENTS.md): Timer settings drafts, validation, coordinator writes, and idle only auto apply.
- [web/src/features/settings/presentation/AGENTS.md](web/src/features/settings/presentation/AGENTS.md): Settings route dialog shell, history state, direct visit fallback, and responsive overflow checks.
- [web/src/features/countdown-timer/AGENTS.md](web/src/features/countdown-timer/AGENTS.md): Countdown timer coordinator, session stores, background timer behavior, notifications, and focus ring conventions.
- [web/src/components/confirm/AGENTS.md](web/src/components/confirm/AGENTS.md): Shared promise based confirmation dialog provider and hook.
- [web/src/features/journal/AGENTS.md](web/src/features/journal/AGENTS.md): Journal entries, notes, Markdown editor, reflection modal, and streak conventions.
- [web/src/features/ui/navigation/AGENTS.md](web/src/features/ui/navigation/AGENTS.md): Navigation link sources, mobile drawer, and z index layering.
- [web/AGENTS.md](web/AGENTS.md): Web workspace React, composition, and interface guidance.
- [web/src/features/auth/AGENTS.md](web/src/features/auth/AGENTS.md): Web auth state, API, and token storage boundaries.
- [web/src/features/profile/AGENTS.md](web/src/features/profile/AGENTS.md): Profile store, calculation, component, and test conventions.
- [web/src/features/sync/AGENTS.md](web/src/features/sync/AGENTS.md): Account data sync adapters, coordinator, outbox, and status conventions.
- [web/src/app/routes/dev/AGENTS.md](web/src/app/routes/dev/AGENTS.md): Development only shell preview route, shared component modes, and theme isolation.
- [app/services/sync/AGENTS.md](app/services/sync/AGENTS.md): Mobile account data sync services, token refresh, and wipe conventions.
- [app/AGENTS.md](app/AGENTS.md): Expo app routing, platform settings, and workspace conventions.
- [packages/shared/AGENTS.md](packages/shared/AGENTS.md): Shared package exports, commands, and platform boundaries.
- [backend/app/Services/Backgrounds/AGENTS.md](backend/app/Services/Backgrounds/AGENTS.md): Private background storage, content verification, cleanup, and purge conventions.
- [backend/AGENTS.md](backend/AGENTS.md): Laravel API workspace, database configuration, response envelope, and backend testing conventions.
- [desktop/AGENTS.md](desktop/AGENTS.md): Electron shell security, custom protocol, packaged renderer, and desktop smoke tests.
