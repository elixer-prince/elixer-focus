# Scope: Elixer Focus System (web)

A social productivity platform: a personal Dashboard for tracked-life evidence and a user-authored goal persona, account-backed Profiles, a social feed home page, live focus sessions, profiles with presence indicators, and friends. The timer lives inside a session context instead of being the homepage. Solo dev learning project, free, no deadline; formula-driven real-life gamification and AI chat are deferred until their inputs and boundaries are designed.

**Build approach:** Skateboard (MVP first; ship the thinnest usable whole, then grow).
**Workflow:** Beta (after /develop, run /check verify then /test). Project default level of rigor.

_These are recommendations to keep your build orderly, not requirements. Skip anything that does not fit: if you already know how to build a feature, use /develop and skip /architect. You decide when a feature is done._

## At a glance

| #   | Feature                            | Phase                 | Status      |
| --- | ---------------------------------- | --------------------- | ----------- |
| 1   | Stack & architecture               | Foundation            | existing    |
| 2   | Coding standards & tooling         | Foundation            | existing    |
| 3   | Design system & UI foundation      | Foundation            | existing    |
| 4   | Data model & local persistence     | Foundation            | existing    |
| 29  | Store persist versioning           | Foundation            | done        |
| 30  | Countdown volatile state cleanup   | Foundation            | done        |
| 31  | Task updatedAt tracking            | Foundation            | done        |
| 33  | Session history and statistics     | Foundation            | done        |
| 20  | Zustand store improvements         | Foundation            | done        |
| 25  | Reusable Modal component           | Foundation            | done        |
| 26  | Shared UI primitives               | Foundation            | done        |
| 24  | Theme validation fix               | Foundation            | done        |
| 28  | Console log cleanup                | Foundation            | done        |
| 22  | Error handling and loading         | Foundation            | done        |
| 23  | Performance audit                  | Foundation            | done        |
| 27  | Design documentation               | Foundation            | done        |
| 21  | API response types                 | Foundation            | done        |
| 59  | App shell layout redesign          | Foundation            | done        |
| 5   | Countdown timer (adaptive pomodoro) | Slice 1 (core loop)   | existing    |
| 45  | Idle and session overrun tracking  | Slice 1 (core loop)   | done        |
| 68  | Idle distraction tracking          | Slice 1 (core loop)   | in-progress |
| 6   | Music player                       | Slice 1 (core loop)   | done        |
| 7   | Task matrix (Eisenhower)           | Slice 1 (core loop)   | existing    |
| 18  | Task editing (inline)              | Slice 1 (core loop)   | done        |
| 8   | Timer settings                     | Slice 2 (settings)    | done        |
| 46  | Focus sessions before long break   | Slice 2 (settings)    | done        |
| 32  | Timer keyboard shortcuts           | Slice 2 (settings)    | cancelled   |
| 9   | Theme settings                     | Slice 2 (settings)    | done        |
| 62  | Custom page backgrounds            | Slice 2 (settings)    | done        |
| 53  | Time format settings               | Slice 2 (settings)    | done        |
| 55  | Adaptive timer mode                | Slice 2 (settings)    | done        |
| 56  | Stopwatch mode                     | Slice 2 (settings)    | done        |
| 57  | Timer settings restyle             | Slice 2 (settings)    | planned     |
| 50  | Settings page redesign             | Slice 2 (settings)    | done        |
| 61  | Settings route modal presentation  | Slice 2 (settings)    | in-progress |
| 35  | Music player custom playlist       | Slice 2 (settings)    | done        |
| 36  | Music player progress display      | Slice 2 (settings)    | dropped     |
| 40  | Music player song validation       | Slice 2 (settings)    | done        |
| 41  | Music player default song fix      | Slice 2 (settings)    | done        |
| 42  | Music player live stream fix       | Slice 2 (settings)    | done        |
| 43  | Music player duplicate songs fix   | Slice 2 (settings)    | done        |
| 44  | Music player dedup migration fix   | Slice 2 (settings)    | done        |
| 10  | Journal                            | Slice 3 (pages)       | done        |
| 63  | Journal entry templates            | Slice 3 (pages)       | in-progress |
| 64  | Journal editor size review         | Slice 3 (pages)       | planned     |
| 66  | Journal search                     | Slice 3 (pages)       | planned     |
| 70  | Journal calorie tracker            | Slice 3 (pages)       | planned     |
| 73  | Journal keyboard shortcuts         | Slice 3 (pages)       | done        |
| 11  | Profile foundation (legacy)        | Slice 3 (pages)       | done        |
| 90  | Dashboard and account Profile split | Slice 3 (pages)       | in-progress |
| 54  | Profile highest streak             | Slice 3 (pages)       | done        |
| 12  | Calendar                           | Slice 3 (pages)       | done        |
| 13  | Brain dump (Bin)                   | Slice 3 (pages)       | done        |
| 52 | Brain dump edited timestamps | Slice 3 (pages) | done |
| 48  | Mobile navigation redesign         | Slice 3 (pages)       | done        |
| 60  | Mobile sidebar layout redesign     | Slice 3 (pages)       | planned     |
| 49  | Personal URL structure             | Slice 3 (pages)       | done        |
| 19  | Subtasks (nested)                  | Slice 3 (pages)       | done        |
| 37  | Task search and filtering          | Slice 3 (pages)       | done        |
| 38  | Task completion animation and archive | Slice 3 (pages)   | done        |
| 39  | Task due dates and priority        | Slice 3 (pages)       | done        |
| 71  | Event and task reminders           | Slice 3 (pages)       | planned     |
| 34  | Adaptive duration logic            | Slice 3 (pages)       | planned     |
| 14  | Auth (login/signup)                | Slice 4 (auth)        | done        |
| 15  | Onboarding flow                    | Slice 4 (auth)        | in-progress |
| 58  | Calendar timeline indicators       | Slice 4 (auth)       | in-progress |
| 88  | Tasks, timer, and Calendar redesign | Slice 4 (auth)       | planned     |
| 17  | Social shell                       | Slice 5 (social shell) | in-progress |
| 80  | Feed home page                     | Slice 5 (social shell) | done        |
| 81  | Live browser                       | Slice 5 (social shell) | done        |
| 82  | Session page                       | Slice 5 (social shell) | done        |
| 83  | Profile presence indicators        | Slice 5 (social shell) | done        |
| 84  | Friends                            | Slice 5 (social shell) | planned     |
| 16  | Gamification & streaks             | Slice 6 (future)      | planned     |
| 85  | Expanded social features           | Slice 6 (future)      | planned     |
| 51  | Account management                 | Slice 6 (future)      | planned     |
| 47  | Sleep schedule                     | Slice 6 (future)      | done        |
| 65  | Theme and template marketplace     | Slice 6 (future)      | planned     |
| 67  | Elixer AI mascot                   | Slice 6 (future)      | planned     |
| 69  | Notes & notebooks                  | Slice 6 (future)      | planned     |
| 72  | Music player playlist grouping     | Slice 6 (future)      | planned     |
| 86  | Real feed author accounts          | Slice 6 (future)      | planned     |
| 89  | Profile avatar upload              | Slice 6 (future)      | planned     |
| 87  | Other user Calendar access         | Slice 6 (future)      | planned     |

## Foundations

### 1. Stack & architecture · existing

React 19 + Vite scaffold with react-router, providers, and layouts; boots locally.

code in `web/`

### 2. Coding standards & tooling · existing

ESLint, Prettier, Husky, commitlint, and Vitest wired up for the web app. Improved with lint-staged for pre-commit formatting, stricter ESLint rules (no-console warnings, no-duplicate-imports, unused-vars with underscore ignore), type-aware parsing for e2e files, root-level scripts covering web and app linting, Prettier config for app/, and a CI workflow for lint and type-check on push and PR.

code in `web/`, `.husky/`, `.github/workflows/`

### 3. Design system & UI foundation · existing

TailwindCSS v4, DaisyUI themes, shared UI components, navbar, sidebar, modals, toasts.

code in `web/src/features/ui/`, `web/src/app/themes/`

### 4. Data model & local persistence · existing

Zustand stores with persist middleware for tasks, countdown state, settings, and theme.

code in `web/src/stores/`, `web/src/features/*/stores/`

### 29. Store persist versioning · done

Six of seven persisted stores have no version or migration handler. If the data model changes (e.g., adding a field to Task), old localStorage data will deserialize without migration, potentially producing undefined values. Only the music player store uses version and migrate.

**Done when:** all persisted stores declare a version number and provide a migrate function so model changes do not corrupt existing data.

code in `web/src/stores/`, `web/src/features/*/stores/`

- [x] Build it: `/develop store persist versioning`
- [x] Test it: `/test store persist versioning`

### 30. Countdown volatile state cleanup · done

The countdown store persists timerRunning, timerPaused, remainingTimeInSeconds, and elapsedTimeInSeconds. These are volatile runtime values that can produce an inconsistent state on page reload (e.g., timerRunning is true but the interval is not actually running). The Countdown provider already saves timerEndTime to localStorage separately for tab throttle resilience.

**Done when:** the countdown store excludes volatile runtime fields from persistence using partialize, so only stable configuration data is persisted.

code in `web/src/features/countdown-timer/stores/countdown-store.ts`

- [x] Build it: `/develop countdown volatile state cleanup`

### 31. Task updatedAt tracking · done

The Task type has createdAt but no updatedAt. With inline editing (feature 18) and planned subtasks (feature 19), tracking when a task was last modified is useful for sync, audit, or sorting purposes.

**Done when:** Task type includes updatedAt, the store updates it on every mutation, and the matrix displays or sorts by it where appropriate.

code in `web/src/features/tasks/types/task.ts`, `web/src/features/tasks/stores/tasks-store.ts`, `web/src/features/tasks/components/Task/Index.tsx`, `web/src/utils/date.ts`

- [x] Build it: `/develop task updatedAt tracking`

### 33. Session history and statistics · done

Store completed sessions with timestamp, type, and duration in the session store. This enables the Journal feature to display daily focus stats and feeds into Gamification later.

**Done when:** completed sessions are recorded with metadata and can be queried by date range.

code in `web/src/features/countdown-timer/types/completed-session.ts`, `web/src/features/countdown-timer/stores/session-history-store.ts`, `web/src/features/countdown-timer/hooks/useCountdownInterval.ts`

- [x] Build it: `/develop session history and statistics`

### 20. Zustand store improvements · done

Organize the Zustand stores which are split between web/src/stores/ (theme, date) and feature level stores (countdown-timer/stores/, tasks/stores/, music-player/stores/, ui/navigation/Navbar/stores/). There is no central index or barrel export, and the store configuration (persist key naming, storage engine) is repeated across stores. Immer is installed but not used in any store, which would make immutable updates cleaner for nested state like tasks with subtasks. Default songs are hardcoded inside the music player store, coupling data to state management.

**Done when:** all stores re export from a central index, use a shared persist configuration helper, apply Immer middleware for cleaner immutable updates, and default song data is decoupled from the store.

code in `web/src/stores/`, `web/src/features/*/stores/`

- [x] Build it: `/develop zustand store improvements`

### 25. Reusable Modal component · done

The current `Modal.tsx` imports from the countdown timer stores and displays timer specific content. It is not a reusable shared component. A generic modal that accepts title, children, and onClose props would serve settings confirmations, task deletion, onboarding, and any future need.

**Done when:** a generic Modal component exists, the timer modal consumes it, and the component handles focus trapping and escape key dismissal.

code in `web/src/components/ui/Modal.tsx`, `web/src/features/countdown-timer/components/TimerModal.tsx`

- [x] Build it: `/develop reusable modal component`

### 26. Shared UI primitives · done

There are no reusable base components like Button, Input, Card, Badge, Avatar, or Spinner. Every feature builds its own UI from raw DaisyUI classes. As the app grows, having typed React wrappers for commonly used patterns would reduce duplication and make design changes easier.

**Done when:** core primitives (Button, Input, Badge, Spinner) exist as typed components with consistent variants, and at least one feature migrates to use them.

- [x] Design it (spec): `/architect shared UI primitives`
- [x] Build it: `/develop shared UI primitives`
  - [x] Spinner component with size and color variants
  - [x] Button component with size, color, loading, and disabled variants
  - [x] Input component with size, error, disabled, readonly, label, and helperText props
  - [x] Badge component with size, color, and style variants
  - [x] Barrel export at ui/index.ts
  - [x] Migrate Timer settings to use Input and Button

      Spec [0002](../specs/web/0002-shared-ui-primitives.md)

### 24. Theme validation fix · done

The `useAppTheme` hook validates themes against a hardcoded `VALID_THEMES` set that includes only the 36 DaisyUI themes. The custom `elixer` theme and premium themes (anime, BR characters, effects) defined in `web/src/app/themes/` are not included, so setting them programmatically is rejected as invalid.

**Done when:** all custom and premium themes are accepted by the validator, and the list stays in sync with the actual theme files.

code in `web/src/config/themes.ts`, `web/src/hooks/useAppTheme.ts`, `web/src/features/settings/theme/components/Index.tsx`

- [x] Build it: `/develop theme validation fix`

### 28. Console log cleanup · done

The `useAppTheme` hook uses `console.log` and `console.error` for debugging. The project has `no-console` set to warn in ESLint, but for a production hook these should be replaced with a proper logging utility or removed.

**Done when:** no console statements remain in `useAppTheme.ts` and the hook works correctly without them.

- [x] Build it: `/develop console log cleanup`

### 22. Error handling and loading · done

Add a global error boundary component that catches React render errors and shows a fallback UI. Create a unified error toast hook that both the axios interceptor and components can use. Add loading skeleton patterns in the shared UI feature for async routes (auth, settings). The router has a 404 page but no global error boundary beyond the layout level error element.

**Done when:** a global error boundary catches render errors, API errors surface consistently via a toast hook, and async routes show loading skeletons.

code in `web/src/components/ui/ErrorBoundary.tsx`, `web/src/components/ui/Skeleton.tsx`, `web/src/hooks/useErrorToast.ts`, `web/src/config/axios.ts`, `web/src/app/router.tsx`

- [x] Build it: `/develop error handling and loading`

### 23. Performance audit · done

Analyze the bundle size and performance of large dependencies. The web app uses GSAP with ScrollTrigger and SplitText (both registered globally in app.tsx). GSAP is a large dependency; if animations are only used in a few components, lazy loading GSAP or using CSS animations for simple cases could reduce the initial bundle. SplitText is a Club GSAP plugin that may not be necessary for the current UI.

**Done when:** bundle analysis is run, GSAP contribution is measured, and lazy loading or CSS alternatives are implemented for components that do not need GSAP eagerly.

Results: GSAP was registered globally in app.tsx but not used anywhere in the codebase. Removing it reduced the JS bundle from 620 kB to 497 kB (gzip: 211 kB to 162 kB, a 23 percent reduction). The 500 kB chunk size warning is now cleared. Dependencies `gsap` and `@gsap/react` are removed from package.json.

code in `web/src/app/app.tsx`, `web/package.json`

- [x] Build it: `/develop performance audit`

### 27. Design documentation · done

There is no `design.md` recording design system decisions, component inventory, or visual direction. The design system exists only as code. Future contributors would need to reverse engineer the patterns from the codebase.

**Done when:** `docs/design.md` documents the theme system, layout structure, shared component conventions, and naming patterns.

- [x] Build it: `/develop design documentation`

### 21. API response types · done

Define a consistent JSON response envelope so every API call returns the same shape. The Laravel backend provides an ApiResponse trait with success, error, and paginated methods. The shared package and web app define matching TypeScript types (ApiResponse<T>, ApiErrorResponse, PaginatedResponse<T>). The Axios interceptor rejects unsuccessful envelopes and keeps successful responses wrapped.

**Done when:** the ApiResponse trait exists, TypeScript types match the envelope, and the Axios interceptor rejects unsuccessful responses while preserving successful envelopes and typed error details. API services read payloads from the envelope's `data` field.

code in `backend/app/Http/Controllers/ApiResponse.php`, `packages/shared/src/types/api.ts`, `web/src/types/api.ts`, and `web/src/config/axios.ts`

- [x] Design it (spec): `/architect api response types`
- [x] Build it: `/develop api response types`

      Spec [0001](../../specs/_root/0001-api-response-envelope.md)

### 59. App shell layout redesign · done

Keep the desktop sidebar as a 72px icon rail at rest. Hover or keyboard focus opens its 280px navigation panel over page content without shifting the navbar or main layout. Keep a compact music control reachable from the rail and reveal the existing full player card on hover or focus. Preserve routes, settings navigation, and mobile behavior.

**Done when:** the desktop rail defaults to icon only, hover and keyboard focus reveal the navigation overlay, the navbar and main content remain aligned to the fixed rail, and the player stays reachable without interrupting playback. Mobile navigation and settings behavior remain unchanged.

- [x] Design it (spec): `/architect app shell layout redesign`
- [x] Build it: `/develop app shell layout redesign`
  - [x] Keep the desktop rail fixed and add the accessible hover and focus overlay without shifting page layout (AC-1, AC-2, AC-3, AC-5)
  - [x] Keep the player reachable from the compact rail and preserve its single instance, playback, and route placement (AC-4, AC-7)
  - [x] Update the development preview and focused interaction and layout tests (AC-1 through AC-7)

**Spec**: [0019](../../specs/web/0019-app-shell-layout-redesign/index.md)

code in `web/src/app/layout/`, `web/src/features/ui/navigation/Sidebar/Default/`, `web/src/features/music-player/components/`, and `web/src/app/routes/dev/`

## Slice 1: core focus loop (MVP)

### 5. Countdown timer (adaptive pomodoro) · existing

Adaptive countdown with focus/break sessions, session switching, focus ring, and alerts.

code in `web/src/features/countdown-timer/`

### 45. Idle and session overrun tracking · done

Track time when no timer is active, including before the first session and between sessions. By default, elapsed time after a session ends continues to count toward that session type until the reflection modal closes; a timer setting can turn off this attribution.

**Done when:** idle time and session overrun are recorded without overlapping totals, and a persisted setting defaults to attributing overrun time to the completed session type until the reflection modal closes.

- [x] Design it (spec): `/architect idle and session overrun tracking`
      Spec [0005](../../specs/web/0005-idle-session-overrun/index.md)
- [x] Build it: `/develop idle and session overrun tracking`
  - [x] Persist interval lifecycle, settings, and deadline recovery (AC-1, AC-2, AC-3, AC-7, AC-11, AC-12)
  - [x] Coordinate timer and reflection across tabs with handoff and fallback (AC-4, AC-5, AC-6, AC-7, AC-8)
  - [x] Add daily Journal stats and the paired weekly comparison chart (AC-2, AC-9, AC-10, AC-11)

code in `web/src/features/countdown-timer/`, `web/src/features/journal/`, `web/src/features/settings/timer/`, and `web/src/app/provider.tsx`

### 68. Idle distraction tracking · in-progress

Log a distraction reason during an idle period, then review recurring reasons to understand what contributes to high idle time.

**Done when:** users can log a distraction against a specific idle instance and review recurring reasons alongside idle time.

- [x] Design it (spec): `/architect idle distraction tracking`
- [x] Build it: `/develop idle distraction tracking`
  - [x] Add the version 5 reason model, migration, and coordinated writes
  - [x] Build the shared prompt and Journal capture and summary loop
  - [x] Add Profile reason summaries, idle history, and the live browser title
  - [x] Add hidden tab notifications and failure handling
- [ ] Verify it: `/check verify idle distraction tracking`
- [x] Test it: `/test idle distraction tracking`
- [ ] Review it (fresh model): `/check review idle distraction tracking`
- [x] Document it: `/document idle distraction tracking`

Reason logging remains implemented, and the feature spec is [0024](../../specs/web/0024-idle-distraction-tracking/index.md). Verification and a fresh model review remain open, so the feature stays in progress.

### 6. Music player · done

Play from a predefined list or a YouTube link; Spotify integration; volume and playback controls.

- [x] Build it: `/develop add lofi songs`
  - [x] Add five user supplied lofi mixes to the recommended defaults (store merge extends existing playlists on restore)
- [x] Build it: `/develop swap music player settings and volume controls`
  - [x] Swap the settings and volume controls in the expanded player.

code in `web/src/features/music-player/`

### 7. Task matrix (Eisenhower) · existing

Drag-and-drop tasks across the Eisenhower categories with a persisted store.

code in `web/src/features/tasks/`

### 18. Task editing (inline) · done

Double-click a task in the matrix to edit title and description inline on the card. Drag-and-drop is paused while editing so the two interactions do not conflict.

**Done when:** user can double-click a task, edit its fields inline, and save changes that persist.

- [x] Design it (spec): `/architect task editing`
- [x] Build it: `/develop task editing`
  - [x] Add updateTask store action and hook (AC-2, AC-7)
  - [x] Inline editor UI with double-click trigger (AC-1, AC-6)
  - [x] Save, cancel, and validation logic (AC-2, AC-3, AC-5)
  - [x] Disable drag during edit (AC-4)
  - [x] Co-located tests (AC-1 through AC-7)
- [x] Test it: `/test task editing`
- [x] Verify it: `/check verify task editing`
      Spec [0001](../specs/web/0001-inline-task-editing.md)

## Slice 2: settings & themes

### 8. Timer settings · done

Configure focus, short break, and long break durations with validation. Card-based UI with save and reset functionality, toast notifications, and auto-sync with the countdown timer.

**Done when:** timer settings persist and drive the countdown timer.

- [x] Finish remaining pieces: `/develop timer settings`
  - [x] Add Toaster to Settings layout
  - [x] Replace alert() with react-hot-toast notifications
  - [x] Remove redundant localStorage saves (session store persists automatically)
  - [x] Add reset button to discard unsaved changes
  - [x] Improve UI with card-based layout
  - [x] Clean up container component styling
  - [x] Co-located tests (47 tests across 7 files)
- [x] Test it: `/test timer settings`
- [x] Verify it: `/check verify timer settings`

code in `web/src/features/settings/timer/`

### 46. Focus sessions before long break · done

Let users choose how many focus sessions happen before a long break in a dedicated settings card, separate from the Focus duration card, keeping the default at four.

**Done when:** the selected focus session count persists, defaults to four, determines when the timer schedules a long break, and appears in its own card separate from Focus duration.

- [x] Design it (spec): [0006](../../specs/web/0006-focus-sessions-before-long-break.md)
- [x] Build it: `/develop focus sessions before long break`
  - [x] Add the count input with draft, validation, save, and reset behavior (AC-1 through AC-3)
  - [x] Persist and sync the selected count through the timer coordinator (AC-4, AC-7, AC-8)
  - [x] Verify cycle scheduling, progress, and transition edge cases (AC-5 through AC-7)
  - [x] Move the count input to a dedicated settings card separate from Focus duration (AC-1)

code in `web/src/features/settings/timer/` and `web/src/features/countdown-timer/`

### 32. Timer keyboard shortcuts · cancelled

Keyboard shortcuts were removed because they conflict with typing on the tasks page and will conflict with future social media features (comments, chats, friend requests). Shortcuts like Space, R, and S fire while the user is trying to type normally.

### 9. Theme settings · done

Pick and preview a theme; persist the choice across sessions. The page displays all 36 DaisyUI themes as circular color previews with a search filter. Selection is saved automatically via Zustand persist middleware and applied app-wide with smooth 500ms transitions.

**Done when:** theme selection persists and applies app-wide.

- [x] Finish remaining pieces: `/develop theme settings`
  - [x] Theme settings page with header, description, and search filter
  - [x] Theme grid with all 36 DaisyUI themes as visual previews
  - [x] Toast notification on theme change
  - [x] Theme persistence via Zustand store (already existed)
  - [x] Co-located tests (18 tests across 3 files)
- [x] Test it: `/test theme settings`

code in `web/src/features/settings/theme/`

### 62. Custom page backgrounds · done

Let users add and use their own still or live backgrounds across app pages, alongside the existing theme choices.

**Done when:** users can add, preview, switch, and remove custom still or live backgrounds, their choice persists across visits, and page content remains readable.

- [x] Design it (spec): `/architect custom page backgrounds`
- [x] Build it: `/develop custom page backgrounds`
  - [x] Add owner scoped media tables, private storage endpoints, and sync support
  - [x] Build the Theme settings collection, upload progress, preview, apply, and still image layer
  - [x] Add video playback, motion handling, and device fallback
  - [x] Add object cleanup and production storage configuration
- [x] Verify it: `/check verify custom page backgrounds`
- [x] Test it: `/test custom page backgrounds`
- [x] Review it (fresh model): `/check review custom page backgrounds`
- [x] Document it: `/document custom page backgrounds`

**Spec**: [0020](../../specs/web/0020-custom-page-backgrounds/index.md), shared with backend feature 5

code in `web/src/features/backgrounds/`, `web/src/app/layout/AppShell.tsx`, and `backend/app/Services/Backgrounds/`

### 53. Time format settings · done

Choose between 12 hour (AM/PM) and 24 hour time display across the entire app. The setting persists and applies immediately to the navbar clock, timer, session history, and journal entries.

**Done when:** user can select a time format, the choice persists across sessions, and all time displays update automatically.

- [x] Build it: `/develop time format settings`
  - [x] Add TimeFormat type and persist to date store with partialize (AC-1)
  - [x] Create settings page with radio selection and live preview (AC-2)
  - [x] Add route and settings navigation link (AC-3)
  - [x] Co-located tests for store and component (AC-4)

code in `web/src/stores/date.ts`, `web/src/features/settings/time-format/`, `web/src/app/routes/settings/TimeFormat.tsx`, `web/src/features/ui/navigation/Sidebar/Settings/constants/links.tsx`, `web/src/app/router.tsx`

### 55. Adaptive timer mode · done

A separate timer mode called Adaptive (alongside Pomodoro) where the user sets a maximum focus time but can stop early when mentally fatigued. The break duration is then calculated as 1/3 to 1/4 of the actual focus time, allowing variable focus lengths based on real-time mental state. Based on Justin Sung's advice that focus does not fit neatly into fixed blocks.

**Done when:** user can toggle between Pomodoro and Adaptive modes, Adaptive mode allows early stop with automatic break calculation (1/3 to 1/4 of focus time), and the mode persists across sessions.

- [x] Design it (spec): `/architect adaptive timer mode`
  - Needs spec: yes (new timer mode with distinct behavior, cross-cutting timer logic, settings UI)
- [x] Implement store/coordinator/hooks/UI
- [x] Tests green (325 tests), lint clean (0 errors), typecheck clean

code in `web/src/features/countdown-timer/`, `web/src/features/settings/timer/`

### 56. Stopwatch mode · done · from spec 0018

A standalone Stopwatch mode alongside Pomodoro and Adaptive: counts up only after Start, has no automatic end, creates no session history, and keeps its state separate from the countdown while the existing timer coordinator owns mode transitions and cross tab coordination.

**Done when:** users can start, pause, resume, stop, and reset a stopwatch, switch between modes without losing either timer's progress or manual pause intent, and the live state survives reloads, tabs, and signed in devices through the existing sync contract.

- [x] Design it (spec): `/architect stopwatch mode`
      Spec: [0018](../../specs/web/0018-stopwatch-mode/index.md)
- [x] Build it: `/develop stopwatch mode`
  - [x] Shared Stopwatch mode and persisted runtime state, migration, coordinator commands, and transition handling (AC-2, AC-3, AC-4, AC-5)
  - [x] Account sync singleton with nullable nested Stopwatch state and legacy compatibility (AC-6)
  - [x] Stopwatch option in the settings draft and save flow (AC-1)
  - [x] Stopwatch controls and mode specific display behavior (AC-2, AC-3, AC-5, AC-7, AC-8)
- [x] Verify it: `/check verify stopwatch mode`
- [x] Test it: `/test stopwatch mode`

code in `web/src/features/countdown-timer/`, `web/src/features/settings/timer/`, `web/src/features/sync/`, `packages/shared/src/timer.ts`, and `backend/app/Services/SyncService.php`

### 57. Timer settings restyle · planned · from spec 0017 follow-up · deferred pending feature 61

Restyle the timer settings layout in FigCraft while keeping the mode, ratio, duration, session count, and overrun controls inside the existing settings draft and coordinator flow, so the restyle changes appearance only. **Paused:** finish the review and documentation for settings route modal presentation (feature 61), then build inside its implemented dialog shell.

**Done when:** the timer settings cards match the approved FigCraft design and every existing settings behavior, validation rule, and test still passes unchanged.

- [ ] Build it: `/develop timer settings restyle`

### 50. Settings page redesign · done · from spec 0011

Refresh Calendar, Timer, and Themes without changing their routes, existing content groups, controls, or behavior. On mobile, make the three settings destinations available through a partial drawer using the same pattern as the regular navigation.

**Done when:** the settings screens follow the existing design system, the mobile drawer provides accessible navigation to Calendar, Timer, and Themes, and all current settings behavior remains unchanged.

- [x] Design it (spec): `/architect settings page redesign`
      Spec: [0011](../../specs/web/0011-settings-page-redesign.md)
- [x] Build it: `/develop settings page redesign`
  - [x] Add accessible mobile settings navigation with the three settings links, keeping the desktop sidebar (AC-3, AC-4)
  - [x] Polish the shared shell and Calendar screen without changing existing behavior (AC-1, AC-2, AC-5)
  - [x] Polish Timer and Themes and add focused tests for existing behavior (AC-1, AC-2, AC-5)

code in `web/src/app/layout/Settings.tsx`, `web/src/features/settings/`, and `web/src/features/ui/navigation/Sidebar/Settings/`

### 61. Settings route modal presentation · in-progress

Open in app settings over the page already in view while keeping the existing settings URLs. Direct visits and invalid background state continue to use the full page settings layout.

**Done when:** all four settings destinations work in the dialog with browser history, refresh restoration, direct visit fallback, and the existing unsaved draft guard.

- [x] Design it (spec): `/architect settings route modal presentation`
- **Spec**: [0023](../../specs/web/0023-settings-route-modal.md)
- [x] Build it: `/develop settings route modal presentation`
  - [x] Capture the app location and add the Timer dialog route while retaining direct route fallback
  - [x] Reuse the settings visual shell across all four routes with desktop and mobile layouts
  - [x] Implement history, refresh, dismissal, and the unsaved draft guard
  - [x] Add regression checks for focus, responsive behavior, and single mounted services
- [x] Verify it: `/check verify settings route modal presentation`
- [x] Test it: `/test settings route modal presentation`
- [ ] Review it (fresh model): `/check review settings route modal presentation`
- [ ] Document it: `/document settings route modal presentation`

code in `web/src/app/layout/Default.tsx`, `web/src/features/settings/presentation/`, and `web/src/features/ui/navigation/Navbar/components/SettingsLink.tsx`

### 35. Music player custom playlist · done

Let users add their own YouTube links as favorites. A text input in the MusicSwitcher dropdown accepts a YouTube URL, extracts the video ID, and appends it to the songs array in localStorage.

**Done when:** user can add, remove, and play custom YouTube songs alongside default songs.

- [x] Build it: `/develop music player custom playlist`

code in `web/src/features/music-player/`

### 36. Music player progress display · dropped

The progress bar was removed to match the published music player. The player shows whether music is Playing or Paused instead of track progress and remaining time.

This feature is no longer part of the current player design.

### 40. Music player song validation · done

When adding a custom YouTube song, the player has no way to know if the video still exists. Users can add broken links that silently fail to play. Also, the default Lofi Girl song (jfKfPfyJRdk) was removed from YouTube and no longer plays.

**Done when:** adding a custom song checks via YouTube oEmbed API that the video exists before adding it, and the default Lofi Girl song is updated to the current stream.

- [x] Build it: `/develop music player song validation`

code in `web/src/features/music-player/`

### 41. Music player default song fix · done

The default Lofi Girl song (jfKfPfyJRdk) was removed from YouTube and no longer plays. Even after updating the default song file, existing users still see the broken video because the store persists the songs array to localStorage. Additionally, a new Linkin Park lofi song was requested as a default.

**Done when:** the store migrates away the defunct video ID from persisted state, and the Linkin Park lofi song is added as a recommended default.

- [x] Build it: `/debug lofi girl not playing`

code in `web/src/features/music-player/`

### 42. Music player live stream fix · done

The default Lofi Girl song was replaced with a 24/7 live stream (rFZHOHl-L8A) which reports an enormous duration, breaking the progress bar. Additionally, the store migration did not merge new default songs (like Linkin Park) into existing persisted playlists, so users never saw newly added defaults.

**Done when:** the live stream is replaced with a regular video with finite duration, and the store migration merges missing default songs into persisted state.

- [x] Build it: `/debug lofi girl still not playing`

code in `web/src/features/music-player/`

### 43. Music player duplicate songs fix · done

The store migration for version 7 merged missing default songs into the persisted playlist, but some users ended up with duplicate entries in the dropdown. Songs appeared twice because the migration combined persisted state with defaults without deduplicating.

**Done when:** the store migration deduplicates the songs array by ID so each song appears only once.

- [x] Build it: `/debug duplicate songs in dropdown`

code in `web/src/features/music-player/`

### 44. Music player dedup migration fix · done

The version 8 deduplication migration was added after some users were already at version 8 in their localStorage, so the migration never ran for them. Their song list still contained duplicates from the version 7 migration.

**Done when:** the store version is bumped to 9 with a deduplication migration that runs for users whose localStorage was already at version 8.

- [x] Build it: `/debug duplicate songs still showing`

code in `web/src/features/music-player/`

## Slice 3: placeholder pages

### 10. Journal · done

Daily writing space with Markdown editor, session stats, calendar navigation, and free form notes. Spec: [0003](../specs/web/0003-journal.md)

**Done when:** journal page renders daily entries with Markdown editing, shows session stats, persists to localStorage, and displays focus time charts and streaks.

- [x] Design it (spec): `/architect journal`
- [x] Build it: `/develop journal`
  - [x] Journal store with DailyEntry and JournalNote types, Zustand persist, core CRUD actions (AC-2, AC-3, AC-10, AC-11)
  - [x] Calendar view with react-day-picker, day marking, click to open (AC-1)
  - [x] Daily entry view with collapsible stats and `@atomic-editor/editor` Markdown editor (AC-2, AC-4, AC-5)
  - [x] Auto save with debounce and draft indicator (AC-3)
  - [x] Quick note creation and editing flow (AC-6)
  - [x] Session reflection modal triggered by session completion event (AC-7)
  - [x] Focus time chart with Chart.js and theme-aware colors (AC-8)
  - [x] Streak counter component (AC-9)
  - [x] Wire Journal route, integrate all components (AC-1, AC-2)
  - [x] Double click on the read only preview enters editing without toggling back (AC-12)
- [x] Verify it: `/check verify journal`
- [x] Test it: `/test journal`
- [x] Sync (record conventions): `/sync`

code in `web/src/app/routes/my/Journal.tsx`, `web/src/features/journal/components/DailyEntry/Index.tsx`, `web/src/features/journal/components/DailyEntry/__tests__/DailyEntry.test.tsx`

### 73. Journal keyboard shortcuts · done

Add platform familiar keyboard shortcuts for Markdown formatting in the editable daily Journal entry. Keep quick notes and session reflections unchanged.

**Done when:** the daily entry supports the specified inline formatting, link, heading, and list shortcuts, preserves selections and Markdown content, and leaves the read only preview and other writing fields unchanged.

- [x] Design it (spec): `/architect journal keyboard shortcuts`
- **Spec**: [0026](../../specs/web/0026-journal-keyboard-shortcuts.md)
- [x] Build it: `/develop journal keyboard shortcuts`
  - [x] Add and test inline formatting and link shortcuts (AC-1 through AC-3, AC-6)
  - [x] Add and test heading and list shortcuts (AC-1, AC-4 through AC-6)

code in `web/src/features/journal/components/DailyEntry/Index.tsx`, `web/src/features/journal/components/DailyEntry/markdown-shortcuts.ts`, `web/src/features/journal/components/DailyEntry/__tests__/DailyEntry.test.tsx`, `web/src/features/journal/components/DailyEntry/__tests__/markdown-shortcuts.test.ts`

### 63. Journal entry templates · in-progress

Let users create and manage personal Markdown Journal templates, with fixed prompts to help start a daily entry. Templates stay in the current browser and are not shared or synced.

**Done when:** users can create and choose a reusable template, prompt, or blank start for an empty daily entry, then continue editing and saving it as Markdown without changing existing entries.

- [x] Design it (spec): `/architect journal entry templates`
- **Spec**: [0022](../../specs/web/0022-journal-entry-templates.md)
- [ ] Build it: `/develop journal entry templates`
  - [ ] Add template records, entry choice state, and a safe Journal migration
  - [ ] Ship the create and apply path from Journal header to Markdown editor
  - [ ] Complete template editing, deletion, prompts, blank starts, and empty entry handling
  - [ ] Add focused coverage for persistence, failures, and accessible dialogs
- [ ] Verify it: `/check verify journal entry templates`
- [ ] Test it: `/test journal entry templates`
- [ ] Review it (fresh model): `/check review journal entry templates`
- [ ] Document it: `/document journal entry templates`

No template implementation is present in the current Journal source.

### 64. Journal editor size review · planned

Measure the production bundle impact of the Journal editor and assess whether a smaller bundle would meaningfully help.

**Done when:** the editor's production bundle impact is measured, and any justified size reduction preserves current Markdown editing behavior.

- [ ] Build it: `/develop journal editor size review`

### 66. Journal search · planned · needs a decision

Search every Journal entry across all dates, including daily writing, session reflections, and quick notes. Leave room for future Journal tags, separate from tags used in posts.

**Done when:** a single search finds matching daily entries, reflections, and quick notes across all dates, and can later include Journal tags without treating them as post tags.

- [ ] Design it (spec): `/architect journal search`

### 70. Journal calorie tracker · planned · needs a decision

Track foods and their calorie amounts in the Journal, show each day's total, and compare it with a daily calorie goal.

**Done when:** you can add, edit, and remove food entries for a date, set a daily calorie goal, and see the day's total and progress toward that goal when you revisit it.

- [ ] Design it (spec): `/architect journal calorie tracker`

### 11. Profile · done

Social media style profile page with identity info, productivity stats, character stat bars, activity feed, achievement badges, and the theme selected in Settings. User can edit name and bio; the theme is displayed as read only profile information. Spec [0004](../../specs/web/0004-profile-page/index.md).

This is the completed legacy local Profile foundation. Its page-role and identity assumptions are split by spec [0028](../../specs/web/0028-dashboard-and-account-profiles/index.md): tracked activity informs the Dashboard, while account identity moves to the separate Profile.

**Done when:** profile page shows user info, real stats from session and task data, fixed placeholder character bars, recent activity, unlockable badges, the theme selected in Settings, and an edit form for name and bio.

- [x] Design it (spec): `/architect profile`
- [x] Build it: `/develop profile`
  - [x] Profile store, header, and edit form for name and bio (AC-1, AC-6, AC-7)
  - [x] Stats row and fixed character stat bars (AC-2, AC-3, AC-8)
  - [x] Activity feed with task completion time migration, badges, theme display, and page wiring (AC-4, AC-5, AC-9)

code in `web/src/app/routes/my/Profile.tsx`

### 90. Dashboard and account Profile split · in-progress · from spec 0028

Split the legacy personal Profile into `/my/dashboard` and an account-backed `/my/profile`. The Dashboard combines factual focus, task, and distraction evidence with a qualitative user-authored goal persona; it does not invent real-life trait scores. The account Profile owns username, display name, and bio, with an identity-only signed-in preview at `/u/:username/profile`; known demo profiles remain supported.

**Done when:** `/my` resolves to the Dashboard, the owner can edit account Profile identity and preview it read only, public responses exclude private account and productivity data, Profile navigation is signed-in-only on desktop and mobile, and legacy local identity is imported only by explicit choice.

- [x] Design it (spec): `/architect dashboard and account profile routes`
      Spec: [0028](../../specs/web/0028-dashboard-and-account-profiles/index.md)
- [ ] Build it: `/develop dashboard and account profile routes`
  - [ ] Build the evidence-based Dashboard and separate persisted goal persona
  - [ ] Add account profile storage/API, owner editor, public preview, and explicit legacy import
  - [ ] Migrate routes, Settings fallback, and signed-in desktop/mobile Profile navigation
- [ ] Verify it: `/check verify dashboard and account profile routes`
- [ ] Test it: `/test dashboard and account profile routes`


### 54. Profile highest streak · done

Display the user's all-time highest focus streak alongside the current streak on the profile page. The highest streak is the maximum number of consecutive days with focus sessions ever achieved.

**Done when:** the profile stats row shows both current streak and highest streak, computed from session history.

- [x] Build it: `/develop profile highest streak`
  - [x] Add `calculateHighestStreak` utility function that finds the longest consecutive streak in session history
  - [x] Add `highestStreak` to `ProfileStats` type and compute it in `calculateProfileStats`
  - [x] Update `ProfileStats` component to display both current and highest streak

code in `web/src/utils/streak.ts`, `web/src/features/profile/utils/profile-data.ts`, `web/src/features/profile/components/ProfileStats.tsx`

### 12. Calendar · done

Build a planner for scheduled tasks and recurring plans. Sleep events, the planned awake rail, actual records, and awake idle totals use the shared Sleep Schedule in feature 47 and spec [0008](../../specs/web/0008-sleep-schedule/index.md); Calendar does not duplicate its data.

**Done when:** Calendar meets its planned task and recurrence criteria, and its sleep events, actual records, progress rail, current time line, and awake totals follow feature 47 and spec [0008](../../specs/web/0008-sleep-schedule/index.md).

- [x] Design it (spec): `/architect calendar`
Spec: [0007](../../specs/web/0007-calendar-planner/index.md)
Sleep integration depends on Sleep Schedule feature 47 and its contract in [spec 0008](../../specs/web/0008-sleep-schedule/index.md).

- [x] Build it: `/develop calendar`
  - [x] Versioned local schedule model, shared task reuse, Day planner, and tab persistence (AC-1, AC-2, AC-3, AC-9)
  - [x] Four calendar views, responsive navigation, and shared week start preference (AC-1, AC-8)
  - [x] Recurrence rules, dated rule segments, and occurrence lifecycle (AC-4, AC-5)
  - [x] Drag and resize, overlap warnings, and next slot suggestions (AC-3, AC-6)
  - [x] Sleep events, actual records, awake totals, and planned rail through feature 47 (AC-7)

code in `web/src/app/routes/my/Calendar.tsx`

### 13. Brain dump (Bin) · done

Placeholder route; implement a brain dump inbox for quick capture.

**Done when:** bin page captures and lists quick notes.

- [x] Design it (spec): `/architect brain dump`
      Spec: [0009](../../specs/web/0009-brain-dump-inbox/index.md)
- [x] Build it: `/develop brain dump`
  - [x] Add the versioned thought store and cross tab coordinator with retry and storage error handling (AC-3, AC-9, AC-11, AC-12, AC-13)
  - [x] Build the route, capture and list flow, delete confirmation, and matching desktop and mobile links (AC-1, AC-2, AC-4, AC-5, AC-8, AC-14)
  - [x] Add live search and inline autosaving edits (AC-6, AC-7, AC-14)
  - [x] Complete cross tab conflict and remote deletion recovery behavior (AC-9, AC-10, AC-12, AC-13)
  - [x] Order the list by updatedAt descending so an edited thought moves to the top (AC-5, AC-6, AC-7)

code in `web/src/app/routes/my/BrainDump.tsx`

### 52. Brain dump edited timestamps · done · from spec 0015

Show a created time on each thought and, once it has been edited, an `Edited` badge with a relative edited time that ages; hovering either time reveals the exact date and time.

**Done when:** an edited thought shows an edited badge with recency, and both times reveal exact values.

- [x] Design it (spec): `/architect brain dump edited timestamps`
      Spec: [0015](../../specs/web/0015-brain-dump-edited-timestamps.md)
- [x] Build it: `/develop brain dump edited timestamps`
  - [x] Show the created time with an exact hover value (AC-1, AC-5)
  - [x] Add the aging `Edited` badge when updatedAt is newer than createdAt (AC-2, AC-3, AC-5)
  - [x] Keep the editor header on the created time and add component tests (AC-1, AC-2, AC-3, AC-4, AC-5)

code in `web/src/features/brain-dump/components/ThoughtCard.tsx`

### 48. Mobile navigation redesign · done · from spec 0010

After the missing page links are added, improve the mobile navigation's appearance and behavior using real usage as a guide. The Brain dump feature only mirrors the desktop page links in the current menu.

**Done when:** the mobile navigation has a clear layout and interaction pattern for all current page links, based on the approved design.

- [x] Design it (spec): `/architect mobile navigation redesign`
      Spec: [0010](../../specs/web/0010-mobile-navigation-redesign.md)
- [x] Build it: `/develop mobile navigation redesign`
  - [x] Build the fixed partial width drawer without moving the page or changing the top bar (AC-1, AC-2)
  - [x] Preserve the page links and add accessible open, close, and reduced motion behavior (AC-3, AC-4)
  - [x] Keep the existing theme and desktop navigation, with responsive navigation tests (AC-5)

code in `web/src/features/ui/navigation/Navbar/`

### 60. Mobile sidebar layout redesign · planned · needs a decision

Use the forthcoming mobile reference image to redesign the mobile sidebar and determine how the navigation and player fit into that layout. Keep the current mobile routes and interactions unless a separate design decision changes them.

**Done when:** the mobile sidebar follows the approved reference, remains usable at supported mobile sizes, and its navigation and player behavior are explicitly defined.

- [ ] Design it (spec): `/architect mobile sidebar layout redesign`

### 49. Personal URL structure · done · from spec 0012

Keep Profile, Journal, Brain dump, Calendar, and Timer under `/my/`. Tasks remain in the shared drawer; legacy `/tasks` and `/my/tasks` URLs redirect to Feed and open the drawer there.

Spec [0028](../../specs/web/0028-dashboard-and-account-profiles/index.md) supersedes only the `/my` destination and Profile route/navigation roles; the other personal paths and shared task drawer contract remain unchanged.

**Done when:** the five personal pages use their canonical `/my/` paths, old personal URLs redirect correctly, task URLs open the shared drawer over Feed, and navigation has no separate Tasks link.

- [x] Design it (spec): `/architect personal URL structure`
      Spec: [0012](../../specs/web/0012-personal-url-structure.md)
- [x] Build it: `/develop personal URL structure`
  - [x] Add canonical routes for personal pages and redirects for old personal and task URLs, with Feed drawer access (AC-1, AC-2, AC-3, AC-5, AC-6, AC-7, AC-8, AC-9)
  - [x] Point shared desktop and mobile navigation to the canonical personal paths, without a Tasks link (AC-4)

code in `web/src/app/router.tsx`, `web/src/app/layout/Default.tsx`, `web/src/app/routes/(root)/Index.tsx`, `web/src/features/tasks/components/TaskDrawer/Index.tsx`, `web/src/features/ui/navigation/Sidebar/Default/constants/links.tsx`, `web/src/app/__tests__/router.test.ts`, and `web/src/features/ui/navigation/__tests__/page-links.test.tsx`

### 19. Subtasks (nested) · done

Tasks can contain subtasks, and subtasks can contain their own subtasks, forming a tree. Each subtask has a title, a done state, and an order position. The parent task shows a progress indicator based on completed subtasks.

**Done when:** user can add, edit, delete, and reorder subtasks within any task, with unlimited nesting depth and progress tracking on parent tasks.

- [x] Design it (spec): [0013](../../specs/web/0013-subtasks/index.md)
- [x] Build it: `/develop subtasks`
  - [x] Add the versioned Subtask store and coordinator support with legacy owner handling (AC-7, AC-8)
  - [x] Build the recursive checklist with add, completion, progress, and accessible expansion (AC-1, AC-2, AC-4)
  - [x] Add inline editing and confirmed subtree deletion, including Task deletion cleanup (AC-3, AC-5, AC-7)
  - [x] Add keyboard and pointer sibling reordering with concurrent move handling (AC-6, AC-8)

code in `web/src/features/tasks/components/Task/SubtaskChecklist.tsx`, `web/src/features/tasks/components/TaskDrawer/Index.tsx`, `web/src/features/tasks/stores/subtasks-store.ts`, `web/src/features/tasks/utils/subtask-tree.ts`, and `web/src/features/calendar/services/calendar-coordinator.ts`

### 37. Task search and filtering · done

Add a search input in the shared task drawer that filters tasks by title, description, or subtask across the categories. Helps users find specific tasks as the list grows.

**Done when:** user can type a search query and see only matching tasks across all columns.

- [x] Build it: `/develop task search and filtering`

### 38. Task completion animation and archive · done

Add a slide out animation when a task is completed. Move completed tasks to a collapsed archive section to keep the matrix clean.

**Done when:** completed tasks animate out and move to an archive section that can be expanded.

- [x] Design it (spec): `/architect task completion animation and archive`
      Spec: [0014](../../specs/web/0014-task-completion-archive.md)
- [x] Build it: `/develop task completion animation and archive`
  - [x] Build the derived archive, active views, ordering, and reopening behavior (AC-1, AC-2, AC-3, AC-4, AC-5, AC-7)
  - [x] Add reduced motion animation, keyboard disclosure, and focus handoff (AC-8)
  - [x] Add regression coverage for Calendar independence, coordinator errors, and updates across tabs (AC-6, AC-9)

code in `web/src/features/tasks/utils/task-archive.ts`, `web/src/features/tasks/components/TaskArchive.tsx`, `web/src/features/tasks/components/Task/Index.tsx`, `web/src/features/tasks/components/Column/TaskList.tsx`, `web/src/features/tasks/components/TaskDrawer/Index.tsx`, `web/src/app/routes/(root)/Index.tsx`, and `web/e2e/tasks.spec.ts`

### 39. Task due dates and priority · done

Add an optional due date field to the Task type with visual indicators (e.g., red border for overdue). Makes the Eisenhower matrix more actionable.

**Done when:** tasks can have due dates, overdue tasks are visually highlighted, and tasks can be sorted by due date.

- [x] Design it (spec): `/architect task due dates and priority`
      Spec: [0015](../../specs/web/0015-task-due-dates-priority/index.md)
- [x] Build it: `/develop task due dates and priority`
  - [x] Add optional deadline data and version 5 coordinator persistence (AC-1, AC-3)
  - [x] Add local deadline editing and active card indicators (AC-2, AC-4, AC-5, AC-6)
  - [x] Add temporary due date sorting and preserve manual order (AC-7, AC-8)

code in `web/src/features/tasks/types/task.ts`, `web/src/features/tasks/utils/task-due-date.ts`, `web/src/features/tasks/stores/tasks-store.ts`, `web/src/features/calendar/services/calendar-coordinator.ts`, `web/src/features/tasks/components/Task/Index.tsx`, `web/src/features/tasks/components/Column/TaskList.tsx`, and `web/src/features/tasks/components/TaskDrawer/Index.tsx`

### 71. Event and task reminders · planned · needs a decision

Send browser notifications five minutes before a scheduled Calendar event, when it starts, and when a task reaches its due time. Keep the event lead time fixed for this first version; user configurable timing can come later.

**Done when:** browser alerts arrive five minutes before and at the start of scheduled events, and when tasks reach their due times.

- [ ] Design it (spec): `/architect event and task reminders`

### 34. Adaptive duration logic · planned

Make the timer truly adaptive by adjusting break or focus duration based on user patterns. If a user consistently skips breaks, suggest shorter breaks. If they complete many sessions in a row, suggest a longer break.

**Done when:** timer suggests adjusted durations based on skip frequency and consecutive session count.

- [ ] Build it: `/develop adaptive duration logic`

## Slice 4: auth & onboarding

### 14. Auth (login/signup) · done

Placeholder auth routes; implement real login and signup flows.

**Done when:** users can sign up, log in, and stay signed in.

- [x] Design it (spec): `/architect auth`
      Spec: [0016](../../specs/web/0016-auth-login-signup/index.md)
- [x] Build it: `/develop auth`
  - [x] Add typed auth API methods and session restore with safe token storage (AC-6, AC-7, AC-11)
  - [x] Build signup, email verification, login, and signed in navigation while keeping app routes public (AC-1, AC-2, AC-3, AC-4, AC-5, AC-6, AC-8)
  - [x] Add logout, password recovery, failure handling, and auth tests (AC-7, AC-9, AC-10, AC-11)

code in `web/src/features/auth/`, `web/src/app/routes/auth/`, `web/src/app/layout/Auth.tsx`, `web/src/config/axios.ts`, `web/src/app/provider.tsx`, `web/src/app/router.tsx`, and `web/src/features/ui/navigation/Navbar/`

### 15. Onboarding flow · in-progress · needs a decision

Placeholder onboarding steps; implement the first-run flow.

**Done when:** new users complete onboarding and land on home.

- [ ] Design it (spec): `/architect onboarding`

code in `web/src/app/routes/onboarding/`

### 58. Calendar timeline indicators · in-progress · from spec 0021

Show the time remaining until planned bedtime and the duration of open gaps between scheduled tasks in Calendar time grids, deriving both from existing local schedule data. This slice does not redesign the shared task drawer or timer dashboard.

**Done when:** Day, Multi-Day, and Week show the next planned bedtime countdown and every positive gap between tasks, including overnight occurrences, with accessible short gap indicators and existing Calendar behavior intact.

- [x] Design it (spec): `/architect calendar timeline indicators`
Spec: [0021](../../specs/web/0021-calendar-timeline-indicators.md)
- [ ] Build it: `/develop calendar timeline indicators`
  - [ ] Derive bedtime countdowns and task gaps from existing schedule data, including overnight occurrences
  - [ ] Render the countdown across time grid views, with rollover and header fallback
  - [ ] Render accessible gap labels and verify existing Calendar behavior remains unchanged
- [ ] Verify it: `/check verify calendar timeline indicators`
- [ ] Test it: `/test calendar timeline indicators`
- [ ] Review it (fresh model): `/check review calendar timeline indicators`
- [ ] Document it: `/document calendar timeline indicators`

### 88. Tasks, timer, and Calendar redesign · planned · from spec 0021 follow-up · needs a decision

Define a shared visual direction for task management, the timer, and Calendar after the Calendar timeline indicators are complete. Keep existing behavior unchanged while improving the visual consistency of these areas.

**Done when:** the approved visual redesign is implemented across task management, the timer dashboard, and Calendar without changing existing behavior.

- [ ] Design it (spec): `/architect tasks timer and Calendar visual redesign`

## Slice 5: social shell

Finish the demo social loop before moving on to broader community and account backed features.

### 17. Social shell · in-progress

Demo social platform shell: feed home, live sessions, session page, profiles, and friends. Real accounts, messaging, and expanded community features remain deferred.

**Done when:** opening the app shows a social feed, users can browse and join live sessions, view profiles with presence indicators, and browse friends; fake data drives the full loop.

- [x] Design it (spec): `/architect social features`
- [x] Build it: `/develop social shell`
  - [x] Feed home page with fake posts and presence indicators
  - [x] Live browser with join links
  - [x] Session page with embedded timer
  - [x] Profile with presence indicators
  - [ ] Friends page
- [ ] Verify it: `/check verify social shell`
- [x] Test it: `/test social shell`

code in `web/src/app/routes/(root)/Index.tsx`, `web/src/app/routes/live/`, `web/src/app/router.tsx`, `web/src/features/ui/navigation/Sidebar/Default/constants/links.tsx`

### 80. Feed home page · done

Feed home page replacing the timer homepage. Shows posts from followed users and friends, with regular posts and focus session updates styled differently. No related or random content.

**Done when:** users open the app to a social feed with posts and focus updates, and each post shows an author presence indicator.

- [x] Build it: `/develop feed home page`
  - [x] Scaffold fake users, posts, and session data
  - [x] Build feed page with post cards, author avatars, presence rings
  - [x] Style regular posts and focus updates differently
  - [x] Double click a post to like it

code in `web/src/app/routes/(root)/Index.tsx`, `web/src/app/routes/(root)/components/PostCard.tsx`, and `web/src/app/routes/(root)/components/StoriesBar.tsx`

### 81. Live browser · done

Browse active broadcast focus sessions and choose one to join. No scrollable lives wheel.

**Done when:** users see active live sessions with broadcaster, task, and session type, and can join one from the browser page.

- [x] Build it: `/develop live browser`
  - [x] Scaffold fake live session data
  - [x] Build live list page with join links to session pages

code in `web/src/app/routes/live/Index.tsx`

### 82. Session page · done

Active session page with embedded timer showing broadcaster's current timer, session type, and what they are doing.

**Done when:** joining a live opens a session page with the embedded countdown timer and session context visible.

- [x] Build it: `/develop session page`
  - [x] Build route for live session id
  - [x] Embed CountdownTimerContainer as broadcaster's timer

code in `web/src/app/routes/live/Session.tsx`

### 83. Profile presence indicators · done

Add the read only other user profile route at `/u/:username/profile` for signed in viewers. Use one demo profile catalog for stable author identity, avatar, display name, bio, and presence. Post author avatars link to their matching profiles, while `/my/profile` remains personal and editable.

**Done when:** a signed in viewer can open each known feed author's catalog backed profile from the post avatar and see avatar, display name, bio, and presence only. Signed out visitors return after login, unknown usernames use the not found behavior, and `/my/profile` remains the current user's personal, editable profile.

- [x] Design it (spec): `/architect post author profiles`
Spec: [0027](../../specs/web/0027-other-user-profiles.md).
- [x] Build it: `/develop other user profiles`
  - [x] Add the catalog backed profile route with identity and presence, login return, and not found handling (AC-1, AC-2, AC-4, AC-5, AC-6)
  - [x] Link post author avatars to the catalog profile with a pointer cursor (AC-2, AC-3)

code in `web/src/app/router.tsx`, `web/src/app/data/demo-profiles.ts`, `web/src/app/routes/u/[username]/`, `web/src/app/routes/(root)/components/PostCard.tsx`, and `web/src/app/components/DemoProfileAvatar.tsx`

### 84. Friends · planned

Browse a demo friends list, see which friends are focusing, and open their profiles. Private messages and friends only posts are outside this first friends slice.

**Done when:** users can view their friends list, see which friends are focusing, and navigate to friend profiles.

- [ ] Build it: `/develop friends`

## Slice 6: future vision (deferred)

Broader social features, gamification, and AI stay deferred until the social shell is solid.

### 16. Gamification & streaks · planned · needs a decision

Streaks, session counts, and rewards to entice task completion. Deferred until core is solid.

**Done when:** streaks and session stats are tracked and shown.

- [ ] Design it (spec): `/architect gamification`

### 85. Expanded social features · planned · needs a decision

Add real social interactions beyond the demo shell, such as progress sharing, leaderboards, or community features. Keep this deferred until the social model is defined.

**Done when:** users can share progress and interact with others beyond the demo feed through an agreed community model.

- [ ] Design it (spec): `/architect expanded social features`

### 51. Account management · planned · from spec 0016

Add a later account page for users to review their account identity and request account deletion. Keep public app access independent from account status.

**Done when:** a signed in user can view account details and delete the account, all active tokens are revoked, and the rest of the app remains public.

- [ ] Design it (spec): `/architect account management` (from spec 0016)

### 47. Sleep schedule · done · from spec 0008

Let people configure a daily wake time and target sleep duration, optionally override bedtime, record actual sleep, and see awake idle totals. Sleep Schedule owns planned values and actual records. Calendar reads planned events and the progress rail from this feature and sends actual event changes through its command boundary. Keep raw idle and session records unchanged, including timer sessions that occur during planned sleep.

**Done when:** Settings can configure the schedule, Calendar uses its planned events and rail and records actual bed and wake times, and per date awake idle totals are derived without changing raw intervals or sessions.

- [x] Design it (spec): `/architect sleep schedule`
Spec: [0008](../../specs/web/0008-sleep-schedule/index.md); Calendar integration contract: [0007](../../specs/web/0007-calendar-planner/index.md); raw interval source contract: [0005](../../specs/web/0005-idle-session-overrun/index.md).
- [x] Build it: `/develop sleep schedule`
  - [x] Add local settings, validation, derived bedtime, and the feature owned write coordinator (AC-1, AC-2, AC-3, AC-7, AC-9)
  - [x] Connect Calendar planned events, progress rail, current time line, and no schedule state (AC-3, AC-4)
  - [x] Add actual bed and wake records, correction, and safe migration recovery (AC-5, AC-7, AC-8)
  - [x] Derive idle awake totals and show them per date in time grid views (AC-3, AC-6)

code in `web/src/features/sleep-schedule/`, `web/src/features/calendar/`, `web/src/features/settings/calendar/Index.tsx`, and `web/src/app/routes/my/Calendar.tsx`

### 65. Theme and template marketplace · planned · needs a decision

Expand the planned theme store so creators can also publish Journal and website templates. Treat official and user created plugins as a separate future feature.

**Done when:** creators can publish theme packages and Journal or website templates, and users can browse, acquire, and apply them; the spec defines package contents and publishing rules.

- [ ] Design it (spec): `/architect theme and template marketplace`

The earlier marketplace spec is absent from the current working tree.

### 67. Elixer AI mascot · planned · needs a decision

Elixer is a conversational AI mascot, visible throughout the web app by default and opened when someone wants focus coaching. It uses Journal entries and focus sessions only when someone chooses to share them, can be turned off in settings, and is planned for mobile as a later app wide step.

**Done when:** Elixer offers conversational coaching grounded only in information the person chooses to share, explains what information it uses, and can be turned off.

- [ ] Design it (spec): `/architect Elixer AI mascot`

### 69. Notes & notebooks · planned · needs a decision

Create a standalone Notes page for notes about anything, separate from Journal entries and Brain dump captures. Group notes in notebooks and use labels to group them across notebooks.

**Done when:** you can create and edit standalone notes on their own page, organize them in notebooks, and apply labels to group and filter notes across notebooks.

- [ ] Design it (spec): `/architect notes and notebooks`

### 72. Music player playlist grouping · planned · needs a decision

Organize music into groups. When a Spotify playlist link is added, create a group titled with the playlist title.

**Done when:** adding a Spotify playlist link creates a group named from its Spotify title and users can manage the group as a music collection.

- [ ] Design it (spec): `/architect music player playlist grouping`

### 86. Real feed author accounts · planned · extends spec 0028

After the account Profile contract is built, migrate real feed authors from demo catalog keys to account-owned identities. Keep the demo catalog available for existing demo posts until feed author ownership and migration are designed.

**Done when:** real feed posts reference stable account identities, profile resolution uses the approved public DTO, and demo posts continue to resolve safely during migration.

- [ ] Design the feed-author migration: `/architect real feed author accounts`

### 89. Profile avatar upload · planned · from spec 0004 follow-up · needs a decision

Let a signed in user upload, replace, or remove their profile avatar instead of using the generic icon. Decide safe storage, ownership, public display, and cleanup rules before accepting image data.

**Done when:** users can manage their profile avatar, approved profiles show the right image, and replaced or removed image data is cleaned up safely.

- [ ] Design it (spec): `/architect profile avatar upload`

### 87. Other user Calendar access · planned · from spec 0012 follow-up · needs a decision

Decide whether a signed in viewer can see another user's Calendar, and define which scheduled items can be shared without exposing private data.

**Done when:** the approved visibility contract is implemented, with private items, unknown users, and unauthorized viewers handled explicitly.

- [ ] Design it (spec): `/architect other user Calendar access`
