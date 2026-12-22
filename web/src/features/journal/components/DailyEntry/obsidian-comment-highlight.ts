import { markdownLanguage } from "@codemirror/lang-markdown";
import type { Extension } from "@codemirror/state";
import {
  Decoration,
  ViewPlugin,
  type DecorationSet,
  type EditorView,
  type ViewUpdate,
} from "@codemirror/view";

import "./obsidian-comment-highlight.css";

type Range = { from: number; to: number };

const findCodeRanges = (markdown: string) => {
  const codeRanges: Range[] = [];

  markdownLanguage.parser.parse(markdown).iterate({
    enter: (node) => {
      if (
        node.name === "CodeBlock" ||
        node.name === "FencedCode" ||
        node.name === "InlineCode"
      ) {
        codeRanges.push({ from: node.from, to: node.to });
      }
    },
  });

  return codeRanges;
};

export const findObsidianCommentRanges = (
  markdown: string,
  protectedRanges: readonly Range[] = findCodeRanges(markdown),
) => {
  const commentRanges: Range[] = [];
  let commentStart = markdown.indexOf("%%");

  while (commentStart !== -1) {
    const protectedRange = protectedRanges.find(
      (range) => commentStart >= range.from && commentStart < range.to,
    );
    if (protectedRange) {
      commentStart = markdown.indexOf("%%", protectedRange.to);
      continue;
    }

    const commentEnd = markdown.indexOf("%%", commentStart + 2);
    if (commentEnd === -1) break;

    commentRanges.push({ from: commentStart, to: commentEnd + 2 });
    commentStart = markdown.indexOf("%%", commentEnd + 2);
  }

  return commentRanges;
};

const commentDecoration = Decoration.mark({ class: "cm-obsidian-comment" });

export const obsidianCommentHighlight: Extension = ViewPlugin.fromClass(
  class {
    decorations: DecorationSet;

    constructor(view: EditorView) {
      this.decorations = this.createDecorations(view.state.doc.toString());
    }

    update(update: ViewUpdate) {
      if (update.docChanged) {
        this.decorations = this.createDecorations(update.state.doc.toString());
      }
    }

    private createDecorations(markdown: string) {
      return Decoration.set(
        findObsidianCommentRanges(markdown).map(({ from, to }) =>
          commentDecoration.range(from, to),
        ),
      );
    }
  },
  { decorations: (plugin) => plugin.decorations },
);
