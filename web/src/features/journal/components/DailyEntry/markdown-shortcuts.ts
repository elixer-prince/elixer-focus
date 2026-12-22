import { EditorSelection, Prec, type Text } from "@codemirror/state";
import { keymap, type Command, type EditorView } from "@codemirror/view";

const toggleInlineFormatting =
  (marker: string): Command =>
  (view) => {
    const { from, to, anchor, head } = view.state.selection.main;
    const selectedText = view.state.doc.sliceString(from, to);

    if (from === to) {
      view.dispatch({
        changes: { from, insert: marker + marker },
        selection: EditorSelection.cursor(from + marker.length),
      });
      return true;
    }

    const doc = view.state.doc;
    const adjacentMarkersMatch =
      from >= marker.length &&
      to + marker.length <= doc.length &&
      doc.sliceString(from - marker.length, from) === marker &&
      doc.sliceString(to, to + marker.length) === marker;
    const adjacentMarkersAreBold =
      marker === "*" &&
      countAdjacentStars(doc, from, -1) === 2 &&
      countAdjacentStars(doc, to, 1) === 2;

    if (adjacentMarkersMatch && !adjacentMarkersAreBold) {
      const selectionFrom = from - marker.length;
      const selectionTo = to - marker.length;
      const selection =
        anchor <= head
          ? EditorSelection.range(selectionFrom, selectionTo)
          : EditorSelection.range(selectionTo, selectionFrom);

      view.dispatch({
        changes: [
          { from: selectionFrom, to: from },
          { from: to, to: to + marker.length },
        ],
        selection,
      });
      return true;
    }

    const isWrapped =
      selectedText.length >= marker.length * 2 &&
      selectedText.startsWith(marker) &&
      selectedText.endsWith(marker) &&
      !(
        marker === "*" &&
        selectedText.startsWith("**") &&
        selectedText.endsWith("**")
      );

    if (isWrapped) {
      const text = selectedText.slice(marker.length, -marker.length);
      const selection =
        anchor <= head
          ? EditorSelection.range(from, from + text.length)
          : EditorSelection.range(from + text.length, from);

      view.dispatch({ changes: { from, to, insert: text }, selection });
      return true;
    }

    const selection =
      anchor <= head
        ? EditorSelection.range(from + marker.length, to + marker.length)
        : EditorSelection.range(to + marker.length, from + marker.length);

    view.dispatch({
      changes: { from, to, insert: marker + selectedText + marker },
      selection,
    });
    return true;
  };

const countAdjacentStars = (doc: Text, position: number, direction: -1 | 1) => {
  let count = 0;
  for (
    let cursor = direction === -1 ? position - 1 : position;
    cursor >= 0 &&
    cursor < doc.length &&
    doc.sliceString(cursor, cursor + 1) === "*";
    cursor += direction
  ) {
    count++;
  }
  return count;
};

const isEscaped = (doc: Text, position: number) => {
  let backslashes = 0;
  for (
    let cursor = position - 1;
    cursor >= 0 && doc.sliceString(cursor, cursor + 1) === "\\";
    cursor--
  ) {
    backslashes++;
  }
  return backslashes % 2 === 1;
};

const findLinkDestination = (view: EditorView, from: number, to: number) => {
  const { doc } = view.state;
  if (
    from === to ||
    from === 0 ||
    isEscaped(doc, from - 1) ||
    isEscaped(doc, to) ||
    doc.sliceString(from - 1, from) !== "[" ||
    doc.sliceString(to, to + 2) !== "]("
  ) {
    return null;
  }

  const destinationFrom = to + 2;
  let nestedParentheses = 0;

  for (let position = destinationFrom; position < doc.length; position++) {
    const character = doc.sliceString(position, position + 1);
    if (character === "\n") return null;
    if (character === "\\") {
      position++;
      continue;
    }
    if (character === "(") {
      nestedParentheses++;
    } else if (character === ")") {
      if (nestedParentheses === 0) {
        return { from: destinationFrom, to: position };
      }
      nestedParentheses--;
    }
  }

  return null;
};

const insertLink: Command = (view) => {
  const { from, to } = view.state.selection.main;
  const selectedText = view.state.doc.sliceString(from, to);
  const existingDestination = findLinkDestination(view, from, to);

  if (existingDestination) {
    view.dispatch({
      selection: EditorSelection.range(
        existingDestination.from,
        existingDestination.to,
      ),
      scrollIntoView: true,
    });
    return true;
  }

  const link = `[${selectedText}]()`;
  const selection =
    from === to
      ? EditorSelection.cursor(from + 1)
      : EditorSelection.cursor(from + selectedText.length + 3);

  view.dispatch({ changes: { from, to, insert: link }, selection });
  return true;
};

const getTouchedLines = (view: EditorView) => {
  const { doc, selection } = view.state;
  const lineNumbers = new Set<number>();

  for (const range of selection.ranges) {
    const firstLine = doc.lineAt(range.from).number;
    const lastLine = doc.lineAt(range.to).number;
    for (let number = firstLine; number <= lastLine; number++) {
      lineNumbers.add(number);
    }
  }

  return [...lineNumbers]
    .sort((left, right) => left - right)
    .map((number) => doc.line(number));
};

const headingPrefix = /^([ \t]*)(#{1,6})(?=[ \t]|$)/;

const toggleHeading =
  (level: number): Command =>
  (view) => {
    const marker = "#".repeat(level);
    const changes: { from: number; to?: number; insert: string }[] = [];

    for (const line of getTouchedLines(view)) {
      const match = headingPrefix.exec(line.text);
      if (match) {
        if (match[2].length === level) continue;
        const markerFrom = line.from + match[1].length;
        changes.push({
          from: markerFrom,
          to: markerFrom + match[2].length,
          insert: marker,
        });
        continue;
      }

      const indentLength = line.text.match(/^[ \t]*/)?.[0].length ?? 0;
      const position = line.from + indentLength;
      changes.push({ from: position, insert: `${marker} ` });
    }

    if (changes.length > 0) view.dispatch({ changes });
    return true;
  };

type ListType = "bulleted" | "numbered" | "checklist";

const listPrefix = /^([ \t]*)(- \[[ xX]\]|[-*+]|\d+[.)])(?=[ \t]|$)([ \t])?/;
const listMarkers: Record<ListType, string> = {
  bulleted: "- ",
  numbered: "1. ",
  checklist: "- [ ] ",
};

const getListType = (marker: string): ListType => {
  if (marker.startsWith("- [")) return "checklist";
  if (/^\d/.test(marker)) return "numbered";
  return "bulleted";
};

const toggleList =
  (type: ListType): Command =>
  (view) => {
    const lines = getTouchedLines(view);
    const matches = lines.map((line) => listPrefix.exec(line.text));
    const removeMarkers = matches.every(
      (match) => match !== null && getListType(match[2]) === type,
    );
    const changes = lines.map((line, index) => {
      const match = matches[index];
      const indentLength =
        match?.[1].length ?? line.text.match(/^[ \t]*/)?.[0].length ?? 0;
      const markerEnd = line.from + (match?.[0].length ?? indentLength);

      if (removeMarkers && match) {
        return {
          from: line.from,
          to: markerEnd,
          insert: match[1],
        };
      }

      return {
        from: line.from + indentLength,
        to: markerEnd,
        insert: listMarkers[type],
      };
    });

    view.dispatch({ changes });
    return true;
  };

const markdownShortcutBindings = [
  { key: "Mod-b", run: toggleInlineFormatting("**") },
  { key: "Mod-i", run: toggleInlineFormatting("*") },
  {
    key: "Alt-Shift-5",
    mac: "Mod-Shift-x",
    run: toggleInlineFormatting("~~"),
  },
  { key: "Mod-Shift-`", run: toggleInlineFormatting("`") },
  { key: "Mod-k", run: insertLink },
  ...Array.from({ length: 6 }, (_, index) => ({
    key: `Mod-Alt-${index + 1}`,
    run: toggleHeading(index + 1),
  })),
  { key: "Mod-Shift-8", run: toggleList("bulleted") },
  { key: "Mod-Shift-7", run: toggleList("numbered") },
  { key: "Mod-Shift-9", run: toggleList("checklist") },
];

export const journalKeyboardShortcuts = Prec.high(
  keymap.of(markdownShortcutBindings),
);
