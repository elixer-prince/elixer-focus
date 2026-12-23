# Settings Presentation

## Overview

Settings route presentation switches between a native dialog over the captured app route and the existing full page settings layout for direct visits.

## Key files

- `SettingsDialogShell.tsx`: chooses dialog or direct layout from `backgroundLocation` history state.
- `SettingsDialog.tsx`: native dialog, settings navigation, focus, history depth, and dismissal behavior.
- `__tests__/`: dialog shell, dialog behavior, and navbar link regression tests.

## Conventions

- Keep settings URLs unchanged and preserve the direct visit fallback.
- Keep shared app services in the background layout; do not mount them inside the dialog.
- Use `backgroundLocation` and `settingsModalDepth` from React Router history state for modal visits.
- The desktop dialog uses `sm:max-w-6xl` so the four column Timer settings grid has enough room.
- At desktop, the dialog box uses a fixed `90vh` height with overflow hidden, while the content pane owns vertical scrolling. Keep the navigation outside that scroll pane.
- For responsive UI changes, verify the real app at representative widths and inspect text, controls, and horizontal overflow before claiming completion.

## Related spec

- [0023](../../../../../docs/specs/web/0023-settings-route-modal.md): settings route modal presentation.

_Drafted by /sync from the introducing change, worth a quick human pass._
