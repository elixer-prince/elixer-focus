# Scope: Elixer Focus System (desktop)

An Electron desktop companion for the existing focus app. Start by packaging the current focus workflow for Linux, before adding desktop specific features.

**Build approach:** Skateboard (MVP first; ship the thinnest usable whole, then grow).
**Workflow:** Alpha (after /develop, run /check verify). The first desktop package needs a real launch and workflow check without adding a full review chain.

_These are recommendations to keep your build orderly, not requirements. Skip anything that does not fit: if you already know how to build a feature, use /develop and skip /architect. You decide when a feature is done._

## At a glance

| # | Feature | Phase | Status |
|---|---------|-------|--------|
| 1 | Electron desktop foundation | Foundation | planned |

## Foundations

### 1. Electron desktop foundation · planned · needs a decision

Package the existing focus workflow as a Linux desktop app. Keep the first slice focused on launching the current experience; identify the browser limitations that need a later desktop specific solution in the design spec.

**Done when:** the existing focus workflow launches in the Electron desktop app on Linux, and the desktop build and data boundaries are defined before adding platform specific capabilities.

- [ ] Design it (spec): `/architect electron desktop foundation`