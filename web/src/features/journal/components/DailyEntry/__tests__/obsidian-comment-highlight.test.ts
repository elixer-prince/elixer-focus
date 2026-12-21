import { EditorState } from "@codemirror/state";
import { markdown, markdownLanguage } from "@codemirror/lang-markdown";
import { EditorView } from "@codemirror/view";
import { afterEach, describe, expect, it } from "vitest";

import { obsidianCommentHighlight } from "../obsidian-comment-highlight";

describe("Obsidian comment highlighting", () => {
  let editor: EditorView | null = null;

  afterEach(() => {
    editor?.destroy();
    editor = null;
  });

  it("styles comment markers like HTML comments without styling code", () => {
    const container = document.createElement("div");
    editor = new EditorView({
      parent: container,
      state: EditorState.create({
        doc: [
          "Visible %%muted note%% text",
          "`%%inline code%%`",
          "~~~md",
          "%% fenced code %%",
          "~~~",
          "    %% indented code %%",
        ].join("\n"),
        extensions: [
          markdown({ base: markdownLanguage }),
          obsidianCommentHighlight,
        ],
      }),
    });

    const comment = container.querySelector(".cm-obsidian-comment");

    expect(comment?.textContent).toBe("%%muted note%%");
    expect(container.querySelectorAll(".cm-obsidian-comment")).toHaveLength(1);
  });
});
