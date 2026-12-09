# Confirm Dialog

## Overview

Shared yes or no confirmation dialog for the web app. `useConfirm()` returns a promise that resolves `true` or `false`, and `ConfirmProvider` renders a single `Modal` (size `sm`, no close button, ghost cancel plus a primary action) styled like the timer settings unsaved changes prompt. It replaces `window.confirm`.

## Key files

| File                  | Owns                                                             |
| --------------------- | ---------------------------------------------------------------- |
| `ConfirmContext.ts`   | `ConfirmFn` type and React context                               |
| `ConfirmProvider.tsx` | Pending request state, the promise resolver, and the `Modal` JSX |
| `useConfirm.ts`       | Context consumer; throws outside `ConfirmProvider`               |

## Conventions

- Call `confirm({ message, confirmLabel?, cancelLabel?, title? })` and `await` the result; defaults are title "Are you sure?", confirm "Confirm", cancel "Cancel".
- `ConfirmProvider` is mounted inside `CountdownProvider` in `web/src/app/provider.tsx`, so it wraps the whole app.
- Only one confirmation can be pending at a time; the modal blocks the UI while open.
- Tests that render components using `useConfirm` must mock `@/components/confirm/useConfirm` or wrap in `ConfirmProvider`.

_Drafted by /sync from the introducing change, worth a quick human pass._
