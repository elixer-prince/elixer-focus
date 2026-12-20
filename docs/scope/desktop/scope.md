# Scope: Elixer Focus System (desktop)

An Electron desktop companion for the existing focus app. Start by packaging the current focus workflow for Linux, before adding desktop specific features.

**Build approach:** Skateboard (MVP first; ship the thinnest usable whole, then grow).
**Workflow:** Alpha (after /develop, run /check verify). The first desktop package needs a real launch and workflow check without adding a full review chain.

_These are recommendations to keep your build orderly, not requirements. Skip anything that does not fit: if you already know how to build a feature, use /develop and skip /architect. You decide when a feature is done._

## At a glance

| # | Feature | Phase | Status |
|---|---------|-------|--------|
| 1 | Electron desktop foundation | Foundation | done |

## Foundations

### 1. Electron desktop foundation · done

Package the existing focus workflow as a Linux desktop app. Keep the first slice focused on launching the current experience; identify the browser limitations that need a later desktop specific solution in the design spec.

**Done when:** the existing focus workflow launches in the Electron desktop app on Linux, and the desktop build and data boundaries are defined before adding platform specific capabilities.

- [x] Design it (spec): `/architect electron desktop foundation`
- **Spec**: [0001](../../specs/desktop/0001-electron-desktop-foundation/index.md)
- **Code**: [desktop](../../desktop/)
- [x] Build it: `/develop electron desktop foundation`
  - [x] Secure Electron workspace and shell, satisfies AC-1 and AC-5
  - [x] Packaged renderer, API, CORS, and isolated profile, satisfies AC-2, AC-3, and AC-4
  - [x] Linux AppImage, smoke tests, and browser capability notes, satisfies AC-1 through AC-6
- [x] Verify it: `/check verify electron desktop foundation`