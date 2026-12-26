# Development Preview Route

## Overview

The development only `/dev/design-preview` route presents the sidebar or music player in isolation, or together in the composed preview.

## Key files

- `DesignPreview.tsx` renders the selected view with the shared sidebar and music player.
- `designPreviewModes.ts` defines the supported view query values and the default mode.
- `__tests__/DesignPreview.test.tsx` covers the preview modes and shared component behavior.

## Conventions

- Register the route only when `import.meta.env.DEV` is true, so production routing and assets exclude the preview.
- Use the actual shared shell components and keep one view active so stateful controls are not duplicated.
- Apply `DEFAULT_THEME` locally on the preview without changing the saved theme preference.

## Commands

Run the focused preview tests from the repository root:

```bash
npm --prefix web run test -- --run src/app/routes/dev/__tests__/DesignPreview.test.tsx
```

## Related spec

- [App shell layout redesign](../../../../../docs/specs/web/0019-app-shell-layout-redesign/index.md)

_Drafted by /sync from the introducing change, worth a quick human pass._
