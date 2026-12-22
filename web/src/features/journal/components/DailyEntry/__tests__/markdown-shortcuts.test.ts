import { afterEach, describe, expect, it } from "vitest";
import { EditorSelection, EditorState } from "@codemirror/state";
import { EditorView } from "@codemirror/view";

import { journalKeyboardShortcuts } from "../markdown-shortcuts";

type KeyModifiers = Pick<
  KeyboardEventInit,
  "altKey" | "ctrlKey" | "metaKey" | "shiftKey"
>;

const inlineShortcuts: {
  name: string;
  key: string;
  modifiers: KeyModifiers;
  marker: string;
}[] = [
  {
    name: "bold",
    key: "b",
    modifiers: { ctrlKey: true },
    marker: "**",
  },
  {
    name: "italic",
    key: "i",
    modifiers: { ctrlKey: true },
    marker: "*",
  },
  {
    name: "strikethrough",
    key: "5",
    modifiers: { altKey: true, shiftKey: true },
    marker: "~~",
  },
  {
    name: "inline code",
    key: "`",
    modifiers: { ctrlKey: true, shiftKey: true },
    marker: "`",
  },
];

const listShortcuts: {
  name: string;
  key: string;
  marker: string;
}[] = [
  { name: "bulleted list", key: "8", marker: "- " },
  { name: "numbered list", key: "7", marker: "1. " },
  { name: "checklist", key: "9", marker: "- [ ] " },
];

const views: { view: EditorView; parent: HTMLDivElement }[] = [];

const createEditor = (
  doc: string,
  selection?: { from: number; to: number },
) => {
  const parent = document.createElement("div");
  document.body.append(parent);
  const view = new EditorView({
    state: EditorState.create({
      doc,
      extensions: [journalKeyboardShortcuts],
      ...(selection
        ? { selection: EditorSelection.range(selection.from, selection.to) }
        : {}),
    }),
    parent,
  });
  views.push({ view, parent });
  return view;
};

const pressKey = (
  view: EditorView,
  key: string,
  modifiers: KeyModifiers = {},
) => {
  const event = new KeyboardEvent("keydown", {
    key,
    bubbles: true,
    cancelable: true,
    ...modifiers,
  });
  view.contentDOM.dispatchEvent(event);
};

afterEach(() => {
  for (const { view, parent } of views.splice(0)) {
    view.destroy();
    parent.remove();
  }
});

describe("Journal Markdown keyboard shortcuts", () => {
  it.each(inlineShortcuts)(
    "$name wraps selected text, preserves selection, and toggles markers off",
    ({ key, modifiers, marker }) => {
      const view = createEditor("focus", { from: 0, to: 5 });

      pressKey(view, key, modifiers);

      expect(view.state.doc.toString()).toBe(`${marker}focus${marker}`);
      expect(view.state.selection.main.from).toBe(marker.length);
      expect(view.state.selection.main.to).toBe(marker.length + 5);

      pressKey(view, key, modifiers);

      expect(view.state.doc.toString()).toBe("focus");
      expect(view.state.selection.main.from).toBe(0);
      expect(view.state.selection.main.to).toBe(5);
    },
  );

  it("toggles italic inside bold text without removing the bold markers", () => {
    const view = createEditor("**focus**", { from: 2, to: 7 });

    pressKey(view, "i", { ctrlKey: true });

    expect(view.state.doc.toString()).toBe("***focus***");

    pressKey(view, "i", { ctrlKey: true });

    expect(view.state.doc.toString()).toBe("**focus**");
    expect(view.state.selection.main.from).toBe(2);
    expect(view.state.selection.main.to).toBe(7);
  });

  it.each(inlineShortcuts)(
    "$name inserts an empty marker pair at the cursor",
    ({ key, modifiers, marker }) => {
      const view = createEditor("");

      pressKey(view, key, modifiers);

      expect(view.state.doc.toString()).toBe(marker + marker);
      expect(view.state.selection.main.from).toBe(marker.length);
      expect(view.state.selection.main.to).toBe(marker.length);
    },
  );

  it("creates a link from selected text and places the cursor in its destination", () => {
    const view = createEditor("focus", { from: 0, to: 5 });

    pressKey(view, "k", { ctrlKey: true });

    expect(view.state.doc.toString()).toBe("[focus]()");
    expect(view.state.selection.main.from).toBe(8);
    expect(view.state.selection.main.to).toBe(8);
  });

  it("inserts an empty link and places the cursor in its label", () => {
    const view = createEditor("");

    pressKey(view, "k", { ctrlKey: true });

    expect(view.state.doc.toString()).toBe("[]()");
    expect(view.state.selection.main.from).toBe(1);
  });

  it("selects an existing link destination, including nested parentheses", () => {
    const destination = "https://example.test/a_(b)";
    const view = createEditor(`[site](${destination})`, { from: 1, to: 5 });

    pressKey(view, "k", { ctrlKey: true });

    expect(view.state.doc.toString()).toBe(`[site](${destination})`);
    expect(view.state.selection.main.from).toBe(7);
    expect(view.state.selection.main.to).toBe(7 + destination.length);
  });

  it("applies heading levels to all selected lines and preserves indentation", () => {
    const markdown = "  # First\n  ## Second\nThird";
    const view = createEditor(markdown, {
      from: 0,
      to: markdown.length,
    });

    pressKey(view, "2", { ctrlKey: true, altKey: true });

    expect(view.state.doc.toString()).toBe("  ## First\n  ## Second\n## Third");
  });

  it("leaves a heading unchanged when its level already matches", () => {
    const view = createEditor("## Already set");

    pressKey(view, "2", { ctrlKey: true, altKey: true });

    expect(view.state.doc.toString()).toBe("## Already set");
  });

  it.each(listShortcuts)(
    "$name converts selected lines and toggles its markers off",
    ({ key, marker }) => {
      const markdown = "  * first\n\t2. second\nthird";
      const view = createEditor(markdown, {
        from: 0,
        to: markdown.length,
      });
      const modifiers = { ctrlKey: true, shiftKey: true };

      pressKey(view, key, modifiers);

      expect(view.state.doc.toString()).toBe(
        `  ${marker}first\n\t${marker}second\n${marker}third`,
      );

      pressKey(view, key, modifiers);

      expect(view.state.doc.toString()).toBe("  first\n\tsecond\nthird");
    },
  );

  it("removes a checked checklist marker from an empty list item", () => {
    const markdown = "- [x]";
    const view = createEditor(markdown, { from: 0, to: markdown.length });

    pressKey(view, "9", { ctrlKey: true, shiftKey: true });

    expect(view.state.doc.toString()).toBe("");
  });
});
