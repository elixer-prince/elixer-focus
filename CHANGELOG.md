# Changelog

All notable changes to this project are documented in this file.
The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/),
and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [Unreleased]

### Added

- New agent skill: `add-expo-secure-store` for secure token storage using Expo SecureStore and iOS Keychain
- New agent skill: `auth-and-secure-storage` for complete sign-in flow with tokens, refresh, protected routes, OAuth PKCE, and Apple sign-in
- New agent skill: `expo-data-fetching` for data fetching patterns in Expo apps (React Query, SWR, authenticated requests, offline support)
- New agent skill: `rn-state-and-storage` for React Native state management and storage choices (AsyncStorage, MMKV, SecureStore, Keychain)
- New agent skill: `jest` for Jest testing conventions and patterns for unit tests
- New agent skill: `jest-react-testing` for Jest and React Testing Library conventions
- New agent skill: `react-native-testing` for React Native Testing Library conventions
- New agent skill: `javascript-testing-patterns` for JavaScript testing patterns and best practices
- Countdown timer: show the estimated end time for running and paused sessions, refreshing the paused estimate as time passes
- Countdown timer: add a configurable idle reminder, defaulting to 15 minutes (5 to 60 in 5 minute steps), that counts visible awake time, pauses during planned sleep, and shows one in app toast per eligible idle stretch
- Countdown timer: add a Stopwatch mode that counts up with Start, Pause, Resume, Stop, and Reset, preserves both timers when switching modes, syncs live state across signed in devices, and never creates session history (see spec 0018)
- Backend authentication API with sign-up, sign-in, token refresh, and email verification (see spec 0002)
- Brain dump: show saved thought count in section title (see spec 0009)
- Music player: add lo-fi default songs and remove Linkin Park VOL 1
- Tasks: include subtask titles in tasks page search
- Sync: persist the active countdown for signed in web accounts, restore running and paused timers across web sessions, and deduplicate repeated completion and interval records (see spec 0006)
- Sync: sync theme preferences across signed in web browsers, applying the account theme on first sync while preserving choices made during setup (see spec 0006)

### Changed

- Sync: poll authenticated web clients every 10 seconds instead of every five minutes, while retaining immediate pulls on focus and visibility changes (see spec 0006)
- Countdown timer: keep adaptive break duration for the entire short break session (see spec 0017)
- Tasks: keep dismissed completed tasks in profile history instead of removing them
- Journal: reset reflection mood and images per session
- Tasks: ignore stray dragover events after canceled drag ends to prevent stale preview resurrection
- Scope: fix stale rollups and remove retired Railway pointer
- Documentation: update for Render cutover (mark production web sign-in done, tick build box, pin Render blueprint to alpha branch)
- Documentation: defer browser session cookie auth in root scope

### Removed

- Railway deployment artifacts after Render cutover (render.yaml, railway.json, railway.scheduler.json, railway.worker.json, railway-smoke-test.md, railway-trial.md, render-free.md)
- Linkin Park VOL 1 from music player default songs

### Fixed

- Wording fixes and save unsaved changes handling
- Sync: prevent wiped local data from overwriting account data on the next sign in. Cleared profile and timer settings now carry epoch timestamps so they lose last write wins, the profile reset no longer stamps a fresh update time, and the sign out wipe fully clears tracked time intervals
- Sync: stop the sync coordinator before wiping stores on session invalidation so cleared data is not queued as deletes that would remove the account's synced data on the next sign in
- Music player: publish the YouTube player instance only after it is ready so controls cannot call player methods before they exist
- Sync: fix a server error that rolled back the whole sync batch when an entity carried an empty string field, such as a blank journal entry. Laravel's empty string middleware rewrote the value to null before the controller saw it, so the endpoint now reads the raw request body instead (see spec 0006)
- Sync: persist brain dump thoughts received from the server locally, so reloading the browser does not treat them as deleted and keeps any capture draft
- Countdown timer: stop the ticking sound at zero even when overrun tracking keeps the timer running
- Countdown timer: smoothly return the focus ring end dot to the arc start on reset and timer restoration
- Music player: fix the volume slider disappearing in Safari when opened
- Navigation: reset scroll position to the top on page changes instead of carrying it over, and restore the saved position on back and forward navigation
- Timer settings: block navigation away from the page while draft values are unsaved, asking to stay or leave, and warn on tab close or reload
- Countdown timer: replace browser confirm dialogs with styled confirmation modals for session switching while running, skipping the countdown, resetting the countdown or session count, and stopping or resetting the stopwatch
- Countdown timer: fix Adaptive mode keeping a leftover Long Break session after switching modes, which could show the wrong session and skip the next Focus session
- Countdown timer: handle timers that expire while the app was not watching through the same coordinator path as a live end, so the finished session is recorded and Adaptive mode never schedules a Long Break
- Sync: send only the latest queued snapshot for singleton data such as active timers, avoiding rejected requests with multiple snapshots
- Sync: calculate clock offset from response receipt time so request latency does not skew adjusted timestamps

### Security

- None
