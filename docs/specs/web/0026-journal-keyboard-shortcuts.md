# 0026. Journal keyboard shortcuts

**Date**: 2026-12-21
**Status**: Accepted

## Summary

This decision adds familiar keyboard shortcuts to the Journal daily entry Markdown editor. It keeps the current editor and saved Markdown, while covering inline formatting, links, headings, and lists. Quick notes and session reflections remain outside this shortcut set.

## Context

The web Journal edits `DailyEntry.content` with `@atomic-editor/editor`, a CodeMirror based Markdown editor. The daily entry component already passes the Markdown value, its change callback, and CodeMirror extensions. It also uses the editor in a separate read only preview. The accepted Journal spec defines the editor and supported Markdown types, but not keyboard shortcuts.

The requested behavior is to format selected text with shortcuts such as bold and italic, then extend that support to useful Markdown actions. Quick notes and reflections use plain text areas and are not part of this decision. The daily entry already saves Markdown through the local Journal store, so shortcuts should change editor content without changing its storage model.

## Requirements

**User stories**:

- As a Journal user, I want keyboard shortcuts for Markdown formatting so I can format my daily entry without leaving the keyboard.

**Acceptance criteria** (the contract, each criterion is IDed and independently checkable):

- **AC-1**: When the editable daily entry has focus, the key map in Feature design invokes the matching formatting action. `Mod` means `Ctrl` on Windows and Linux, and `Command` on macOS. `Alt` means `Option` on macOS.
- **AC-2**: Bold, italic, strikethrough, and inline code shortcuts wrap selected text in their matching Markdown markers, keep the text selected, and remove the matching outer markers when the same shortcut is used again on that formatted selection. With no selection, each shortcut inserts its matching marker pair and places the caret between the markers.
- **AC-3**: The link shortcut turns selected text into a Markdown link label and places the caret in the empty destination. With no selection, it inserts `[]()` and places the caret in the label. When the selected text is already a Markdown link label, the shortcut keeps the label and link and selects the current destination for editing.
- **AC-4**: A heading shortcut applies its requested level from one to six to the current line, or to every line touched by the selection. It replaces an existing heading prefix and leaves the line unchanged when that level is already set.
- **AC-5**: Bulleted list, numbered list, and checklist shortcuts act on the current line, or every line touched by the selection. They preserve leading indentation and line text. Pressing the same list shortcut removes its marker when all touched lines already use that type. Otherwise, it applies the requested type to every touched line, replacing any existing list marker.
- **AC-6**: Shortcuts run only while the editable daily entry editor is focused. They do not run in the read only preview, quick notes, reflections, or elsewhere in the app. Resulting Markdown continues through the existing change callback and save behavior, with no change to stored data or other standard editor commands.

## Options considered

### Option 1: Extend the existing editor

Add CodeMirror key bindings to the existing editable daily entry and transform its Markdown in place. The editor already accepts extensions and controls changes through the Journal component. (basis: `web/src/features/journal/components/DailyEntry/Index.tsx`, `docs/specs/web/0003-journal.md`)

**Pros**:

- Keeps the current editor, Markdown storage, comment decoration, and save path.
- Limits keyboard handling to the editor that owns the content.
- Adds no new package or migration.

**Cons**:

- Selection wrapping and line transforms need focused implementation and tests.
- The fixed key map is not user configurable.

### Option 2: Replace through a gradual rollout

Build a replacement editor alongside the current one, validate its Markdown behavior, then switch the daily entry after the new editor is proven. This lowers cutover risk, but is unnecessary for adding a focused key map. (basis: the existing editor is established in `docs/specs/web/0003-journal.md`)

**Pros**:

- Allows the current editor to remain available until the replacement is checked.
- Provides a gradual path if the current editor later blocks a larger editing need.

**Cons**:

- Temporarily duplicates editor behavior and selection handling.
- Adds migration and verification work for a small shortcut feature.

### Option 3: Replace the editor

Move the Journal to a different Markdown editor with its own formatting commands. This could provide a broader set of built in controls, but replaces a working editor to add a small capability. (basis: `docs/specs/web/0003-journal.md`, which records the existing CodeMirror choice and inline preview)

**Pros**:

- A different editor might offer more formatting commands without custom key bindings.
- Could be considered if the current editor later blocks a larger editing need.

**Cons**:

- Risks breaking current Markdown preview, comment styling, and selection behavior.
- Adds migration and testing work without a requirement to change the editor.

## Decision

**Chosen option**: Option 1: Extend the existing editor

Keep `@atomic-editor/editor` and add a focused CodeMirror key map to the editable daily entry. Use Obsidian's fixed bold and italic shortcuts, then use Google Docs' documented shortcuts for the additional actions where they map cleanly to Markdown. Where a macOS equivalent is not verified, use the platform native modifier as the project's mapping. (basis: `web/AGENTS.md`, `docs/specs/web/0003-journal.md`, Obsidian Editing shortcuts, and Google Docs keyboard shortcuts)

## Rationale

The current editor already exposes CodeMirror extensions and reports Markdown changes through the Journal component. Adding commands there keeps formatting within the existing editor state and avoids duplicating content or persistence. Replacing the editor would put the established inline preview and comment decoration at risk for no meaningful benefit.

Obsidian documents bold and italic as fixed editing shortcuts, while its other command hotkeys are configurable. Google Docs documents headings, lists, checklists, links, and strikethrough shortcuts that can map to Markdown actions. Its computer shortcut page confirms the checklist binding for PC, but the checked result did not confirm a macOS equivalent. The agreed `Command+Shift+9` mapping on macOS is therefore a project choice based on the platform native modifier, not a Google Docs default. Inline code has no shared default in these sources, so its shortcut uses the Markdown backquote key as the direct cue.

## Feature design

**Data model sketch**:

No new entity or field. The editor continues to read and update `DailyEntry.content`, a Markdown string defined in Journal spec 0003.

**API surface**:

No backend API. Each shortcut is a local CodeMirror editor command. The command updates the editor document, which continues through `markdownSource`, `onMarkdownChange`, and the existing Journal save path.

**Shortcut map**:

| Action | Windows and Linux | macOS | Markdown effect |
| --- | --- | --- | --- |
| Bold | `Ctrl+B` | `Command+B` | `**text**` |
| Italic | `Ctrl+I` | `Command+I` | `*text*` |
| Strikethrough | `Alt+Shift+5` | `Command+Shift+X` | `~~text~~` |
| Inline code | `Ctrl+Shift+Backquote` | `Command+Shift+Backquote` | `` `text` `` |
| Link | `Ctrl+K` | `Command+K` | `[text](url)` |
| Heading level 1 to 6 | `Ctrl+Alt+1` to `Ctrl+Alt+6` | `Command+Option+1` to `Command+Option+6` | `#` to `######` at the start of each affected line |
| Bulleted list | `Ctrl+Shift+8` | `Command+Shift+8` | `- ` |
| Numbered list | `Ctrl+Shift+7` | `Command+Shift+7` | `1. ` |
| Checklist | `Ctrl+Shift+9` | `Command+Shift+9` (project mapping) | `- [ ] ` |

`Backquote` is the physical key that produces the Markdown backtick on a US keyboard. The shortcut is active only in the editable daily entry.

**Value sourcing** (every value each action produces, computes, or displays names where it comes from):

| Action | Value produced or displayed | Source |
| --- | --- | --- |
| Inline formatting | Updated Markdown and selection range | Current CodeMirror document, its selection, and the marker for the invoked command |
| Link formatting | Link label, destination, and resulting Markdown | Current CodeMirror selection and document; the user enters the destination at the resulting caret |
| Heading command | Heading prefix and affected lines | Invoked heading level and the current CodeMirror line or selected line range |
| List command | List prefix and affected lines | Invoked list type and the current CodeMirror line or selected line range |
| Save | Updated daily entry Markdown | `DailyEntry.content` through the existing `onMarkdownChange` callback and Journal store |

**Key invariants**:

- Saved content remains plain Markdown in `DailyEntry.content`.
- Shortcut commands do not change entry identity, dates, notes, or session data.
- A selected text range is preserved when inline markers are added or removed.
- Line commands preserve leading indentation and text, and act on every line touched by a selection.
- The key map is attached only to the editable daily entry. Existing comment decorations and read only preview behavior remain intact.
- Existing CodeMirror undo, redo, copy, paste, and selection commands continue to work.

**Security model**:

No new access or security behavior. Journal content remains local browser data under the existing Journal store. Shortcuts do not add a network request or expose content outside the editor.

**Critical test scenarios** (each maps to an acceptance criterion in ## Requirements):

- Apply bold and italic to a selection, verify markers and selection are preserved, then invoke the command again and verify the markers are removed, verifies **AC-1**, **AC-2**.
- Invoke inline formatting with no selection, type between the inserted markers, and verify Markdown reaches the existing save path, verifies **AC-2**, **AC-6**.
- Create a link from selected text and from an empty selection, then edit the destination of an existing link, verifies **AC-3**.
- Apply each heading level to the current line and a multi line selection, verifying existing heading prefixes are replaced, verifies **AC-4**.
- Apply, convert, and remove list markers on selected lines, verifying indentation and text remain unchanged, verifies **AC-5**.
- Confirm shortcuts do not run in the preview, quick notes, reflections, or elsewhere, and standard editor commands still work, verifies **AC-6**.

## Build plan

The project uses the Skateboard approach, so the first slice should deliver a small usable set of inline formatting before the remaining commands extend it.

1. [x] Add focused CodeMirror key bindings for bold and italic in the editable daily entry, including selection wrapping, empty selection insertion, and marker removal, satisfies **AC-1**, **AC-2**, **AC-6**.
2. [x] Extend the same key map with strikethrough, inline code, and link editing, then test selected and empty selections, satisfies **AC-1**, **AC-2**, **AC-3**, **AC-6**.
3. [x] Add heading, bulleted list, numbered list, and checklist line commands, then test touched line ranges, prefix replacement, toggling, and indentation preservation, satisfies **AC-1**, **AC-4**, **AC-5**, **AC-6**.

## Consequences

**Positive**:

- Journal users can format Markdown without leaving the editor.
- Existing content, editor, save behavior, and local data remain unchanged.
- The shortcut map is based on documented conventions where available.

**Negative / tradeoffs**:

- The fixed shortcut map cannot be customized by users.
- Some number row combinations may vary across keyboard layouts.
- `Ctrl+K` is also used by some browsers, so the editor must capture it only while the editable entry has focus.

**Neutral**:

- No schema migration, API change, new dependency, or environment configuration is needed.

## References

**Project sources** (verifiable, in this repo):

- `web/src/features/journal/components/DailyEntry/Index.tsx`, the current editor, extension, and preview integration.
- `web/src/features/journal/AGENTS.md`, Journal editor and persistence conventions.
- `docs/specs/web/0003-journal.md`, the accepted Journal decision and `DailyEntry.content` model.

**Practices & standards**:

- Editor scoped keyboard commands, so formatting keys do not become app wide shortcuts.
- Platform native modifier keys for familiar keyboard access.

**Links** (web verified only, `sources+links` level only):

- Obsidian Editing shortcuts: https://help.obsidian.md/Editing+and+formatting/Editing+shortcuts
- Obsidian Hotkeys: https://help.obsidian.md/hotkeys
- Obsidian Basic formatting syntax: https://help.obsidian.md/bases/syntax
- Google Docs keyboard shortcuts for computers: https://support.google.com/docs/answer/179738?hl=en&co=GENIE.Platform%3DDesktop