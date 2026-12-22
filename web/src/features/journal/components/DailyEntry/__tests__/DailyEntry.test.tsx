import { afterEach, describe, expect, it, vi } from "vitest";

import {
  act,
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react";
import { EditorSelection } from "@codemirror/state";
import { EditorView } from "@codemirror/view";
import type { AtomicCodeMirrorEditorHandle } from "@atomic-editor/editor";

import DailyEntryView from "@/features/journal/components/DailyEntry/Index";

const mocks = vi.hoisted(() => ({
  trackedIntervals: [] as Array<{
    id: string;
    kind: "idle" | "overrun";
    startedAt: number;
    endedAt: number | null;
    sessionId: string | null;
    userId: string | null;
    createdAt: number;
    updatedAt: number;
  }>,
  distractionLogs: [] as Array<{
    id: string;
    intervalId: string;
    reasonCode: string;
    note: string | null;
    userId: string | null;
    createdAt: number;
    updatedAt: number;
  }>,
  sessions: [] as Array<{
    id: string;
    sessionType: "Focus" | "Short Break" | "Long Break";
    durationInSeconds: number;
    completedAt: number;
  }>,
  focusTime: 0,
  entryContent: "",
  saveEntry: vi.fn(),
}));

vi.mock("@/features/journal/stores/journal-store", () => {
  const entry = {
    id: "entry-1",
    date: "2026-01-15",
    userId: null,
    content: "",
    createdAt: 1000,
    updatedAt: 1000,
  };
  const getEntryByDate = vi.fn((date: string) =>
    date === "2026-01-15"
      ? { ...entry, content: mocks.entryContent }
      : undefined,
  );
  return {
    useGetEntryByDate: () => (date: string) =>
      date === "2026-01-15" ? entry : undefined,
    useJournalStore: {
      getState: () => ({
        saveEntry: mocks.saveEntry,
        getEntryByDate,
      }),
    },
    useSaveEntry: () => vi.fn(),
  };
});

vi.mock("@/features/countdown-timer/stores/session-history-store", () => ({
  getSessionsByDay: vi.fn(() => mocks.sessions),
  getTotalFocusTime: vi.fn(() => 0),
  useSessions: vi.fn(() => mocks.sessions),
  useTrackedIntervals: vi.fn(() => mocks.trackedIntervals),
  useDistractionLogs: vi.fn(() => mocks.distractionLogs),
  useGetTotalFocusTime: vi.fn(() => mocks.focusTime),
  getSessionCountsByType: vi.fn(() => ({
    Focus: 0,
    "Short Break": 0,
    "Long Break": 0,
  })),
}));

vi.mock("@/utils/formatting", () => ({
  formatElapsedTime: vi.fn((seconds: number) => `${seconds}s`),
}));

vi.mock("@/components/ui", () => ({
  Badge: ({
    children,
    color,
    size,
  }: {
    children: React.ReactNode;
    color?: string;
    size?: string;
  }) => <span className={`badge-${color} badge-${size}`}>{children}</span>,
  Button: ({
    children,
    size,
    color,
    onClick,
    disabled,
  }: {
    children: React.ReactNode;
    size?: string;
    color?: string;
    onClick?: () => void;
    disabled?: boolean;
  }) => (
    <button
      type="button"
      className={`btn btn-${color} btn-${size}`}
      onClick={onClick}
      disabled={disabled}
    >
      {children}
    </button>
  ),
}));

vi.mock("@atomic-editor/editor", () => ({
  AtomicCodeMirrorEditor: ({
    markdownSource,
    onMarkdownChange,
    editorHandleRef,
    extensions,
  }: {
    markdownSource?: string;
    onMarkdownChange?: (value: string) => void;
    extensions?: readonly unknown[];
    editorHandleRef?: {
      current: AtomicCodeMirrorEditorHandle | null;
    };
  }) => {
    const handleContentRef = (element: HTMLDivElement | null) => {
      if (!editorHandleRef) return;
      editorHandleRef.current = element
        ? {
            focus: vi.fn(),
            undo: vi.fn(),
            redo: vi.fn(),
            openSearch: vi.fn(),
            closeSearch: vi.fn(),
            revealText: vi.fn(),
            isSearchOpen: vi.fn(() => false),
            getMarkdown: vi.fn(() => markdownSource || ""),
            getContentDOM: () => element,
            setReadOnly: vi.fn(),
          }
        : null;
    };

    return (
      <>
        <textarea
          data-testid="journal-editor"
          data-extension-count={extensions?.length ?? 0}
          value={markdownSource || ""}
          onChange={(event) => onMarkdownChange?.(event.target.value)}
        />
        <div data-testid="editor-content" ref={handleContentRef}>
          <div contentEditable={false}>{markdownSource || ""}</div>
        </div>
      </>
    );
  },
}));

vi.mock("react-icons/md", () => ({
  MdExpandLess: () => <span>▼</span>,
  MdExpandMore: () => <span>▶</span>,
  MdEdit: () => <span>✎</span>,
  MdVisibility: () => <span>👁</span>,
}));

afterEach(() => {
  vi.clearAllMocks();
  vi.restoreAllMocks();
  vi.useRealTimers();
  mocks.trackedIntervals = [];
  mocks.distractionLogs = [];
  mocks.sessions = [];
  mocks.focusTime = 0;
  mocks.entryContent = "";
});

describe("DailyEntry component", () => {
  it("renders the formatted date", () => {
    render(<DailyEntryView selectedDate={new Date(2026, 0, 15)} />);

    expect(screen.getByText("Thursday, January 15, 2026")).toBeInTheDocument();
  });

  it("renders the Edit button by default", () => {
    render(<DailyEntryView selectedDate={new Date(2026, 0, 15)} />);

    expect(screen.getByText("Edit")).toBeInTheDocument();
  });

  it("keeps focus stats collapsed until opened", () => {
    render(<DailyEntryView selectedDate={new Date(2026, 0, 15)} />);

    const statsToggle = screen.getByRole("button", { name: /Focus Stats/ });
    const emptyMessage = screen.getByText("No sessions completed today yet.");

    expect(statsToggle).toHaveAttribute("aria-expanded", "false");
    expect(emptyMessage).not.toBeVisible();

    fireEvent.click(statsToggle);

    expect(statsToggle).toHaveAttribute("aria-expanded", "true");
    expect(emptyMessage).toBeVisible();
  });

  it("renders idle intervals after the journal entry text", () => {
    mocks.entryContent = "A journal entry";
    render(<DailyEntryView selectedDate={new Date(2026, 0, 15)} />);

    const entryText = screen.getByTestId("editor-content");
    const idleIntervalsToggle = screen.getByRole("button", {
      name: /Idle Intervals/,
    });

    expect(
      entryText.compareDocumentPosition(idleIntervalsToggle) &
        Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy();
  });

  it("keeps idle intervals collapsed until opened", () => {
    render(<DailyEntryView selectedDate={new Date(2026, 0, 15)} />);

    const idleIntervalsToggle = screen.getByRole("button", {
      name: /Idle Intervals/,
    });

    expect(idleIntervalsToggle).toHaveAttribute("aria-expanded", "false");
    expect(
      screen.getByText(
        "Review the time that overlaps this day and add the reasons you remember.",
      ),
    ).not.toBeVisible();

    fireEvent.click(idleIntervalsToggle);

    expect(idleIntervalsToggle).toHaveAttribute("aria-expanded", "true");
    expect(
      screen.getByText(
        "Review the time that overlaps this day and add the reasons you remember.",
      ),
    ).toBeVisible();
  });

  it("shows no sessions message when there are no sessions", () => {
    render(<DailyEntryView selectedDate={new Date(2026, 0, 15)} />);

    fireEvent.click(screen.getByRole("button", { name: /Focus Stats/ }));

    expect(
      screen.getByText("No sessions completed today yet."),
    ).toBeInTheDocument();
  });

  it("shows tracking stats for an idle only day", () => {
    const start = new Date(2026, 0, 15).getTime();
    mocks.trackedIntervals = [
      {
        id: "idle-1",
        kind: "idle",
        startedAt: start,
        endedAt: null,
        sessionId: null,
        userId: null,
        createdAt: start,
        updatedAt: start,
      },
    ];

    render(<DailyEntryView selectedDate={new Date(2026, 0, 15)} />);

    fireEvent.click(screen.getByRole("button", { name: /Focus Stats/ }));

    expect(screen.getByText("Idle Time")).toBeInTheDocument();
    expect(screen.getByText("Total Focus Time")).toBeInTheDocument();
    expect(
      screen.queryByText("No sessions completed today yet."),
    ).not.toBeInTheDocument();
  });

  it("includes overruns in focus and break totals and caps idle to the remaining day", () => {
    const start = new Date(2026, 0, 15).getTime();
    const focusCompletedAt = start + 2 * 60 * 60 * 1_000;
    const breakCompletedAt = start + 3 * 60 * 60 * 1_000;
    const focusSessionId = "focus-session";
    const breakSessionId = "break-session";
    mocks.sessions = [
      {
        id: focusSessionId,
        sessionType: "Focus",
        durationInSeconds: 2 * 60 * 60,
        completedAt: focusCompletedAt,
      },
      {
        id: breakSessionId,
        sessionType: "Short Break",
        durationInSeconds: 60 * 60,
        completedAt: breakCompletedAt,
      },
    ];
    mocks.focusTime = 2 * 60 * 60;
    mocks.trackedIntervals = [
      {
        id: "idle-1",
        kind: "idle",
        startedAt: start,
        endedAt: start + 24 * 60 * 60 * 1_000,
        sessionId: null,
        userId: null,
        createdAt: start,
        updatedAt: start + 24 * 60 * 60 * 1_000,
      },
      {
        id: "focus-overrun",
        kind: "overrun",
        startedAt: focusCompletedAt,
        endedAt: focusCompletedAt + 30 * 60 * 1_000,
        sessionId: focusSessionId,
        userId: null,
        createdAt: focusCompletedAt,
        updatedAt: focusCompletedAt + 30 * 60 * 1_000,
      },
      {
        id: "break-overrun",
        kind: "overrun",
        startedAt: breakCompletedAt,
        endedAt: breakCompletedAt + 10 * 60 * 1_000,
        sessionId: breakSessionId,
        userId: null,
        createdAt: breakCompletedAt,
        updatedAt: breakCompletedAt + 10 * 60 * 1_000,
      },
    ];

    render(<DailyEntryView selectedDate={new Date(2026, 0, 15)} />);

    fireEvent.click(screen.getByRole("button", { name: /Focus Stats/ }));

    expect
      .soft(screen.getByText("Total Focus Time").nextElementSibling)
      .toHaveTextContent("9000s");
    const breakLabel = screen.queryByText("Total Break Time");
    expect.soft(breakLabel).not.toBeNull();
    expect.soft(breakLabel?.nextElementSibling).toHaveTextContent("4200s");
    expect
      .soft(screen.getByText("Idle Time").nextElementSibling)
      .toHaveTextContent("73200s");
    expect(screen.getByRole("status")).toHaveTextContent(
      "may not match the original time allocation",
    );
  });

  it("shows idle interval reasons and their associated daily summary", () => {
    const start = new Date(2026, 0, 15, 10).getTime();
    mocks.trackedIntervals = [
      {
        id: "idle-with-reason",
        kind: "idle",
        startedAt: start,
        endedAt: start + 60_000,
        sessionId: null,
        userId: null,
        createdAt: start,
        updatedAt: start + 60_000,
      },
    ];
    mocks.distractionLogs = [
      {
        id: "reason-1",
        intervalId: "idle-with-reason",
        reasonCode: "phone-social",
        note: "Private note",
        userId: null,
        createdAt: start,
        updatedAt: start,
      },
    ];

    render(<DailyEntryView selectedDate={new Date(2026, 0, 15)} />);

    fireEvent.click(screen.getByRole("button", { name: /Idle Intervals/ }));

    expect(
      screen.getByText("Phone or social", { selector: "span.badge-primary" }),
    ).toBeInTheDocument();
    expect(screen.getByText("Associated Time by Reason")).toBeInTheDocument();
    expect(screen.getByText("Add or Edit Reasons (1)")).toBeInTheDocument();
    fireEvent.click(screen.getByText("Add or Edit Reasons (1)"));
    expect(screen.getByRole("textbox", { name: "Optional note" })).toHaveValue(
      "Private note",
    );
  });

  it("shows placeholder text in view mode when entry is empty", () => {
    render(<DailyEntryView selectedDate={new Date(2026, 0, 15)} />);

    expect(
      screen.getByText("Click Edit to start writing your journal entry."),
    ).toBeInTheDocument();
  });

  it("hides Markdown comments in view mode but keeps them in edit mode", () => {
    const markdown = [
      "Visible text <!-- private note --> after text",
      "<!-- standalone private note -->",
      "Line after comment",
      "",
      "`<!-- inline code -->`",
      "",
      "~~~md",
      "<!-- fenced code -->",
      "~~~",
    ].join("\n");
    mocks.entryContent = markdown;

    render(<DailyEntryView selectedDate={new Date(2026, 0, 15)} />);

    const renderedEntry = screen.getByTestId("editor-content");
    expect(renderedEntry).toHaveTextContent("Visible text");
    expect(renderedEntry).toHaveTextContent("after text");
    expect(renderedEntry).not.toHaveTextContent("private note");
    expect(renderedEntry).toHaveTextContent("<!-- inline code -->");
    expect(renderedEntry).toHaveTextContent("<!-- fenced code -->");
    expect(screen.getByTestId("journal-editor")).toHaveValue(
      [
        "Visible text after text",
        "Line after comment",
        "",
        "`<!-- inline code -->`",
        "",
        "~~~md",
        "<!-- fenced code -->",
        "~~~",
      ].join("\n"),
    );

    fireEvent.click(screen.getByText("Edit"));

    expect(screen.getByTestId("journal-editor")).toHaveValue(markdown);
  });

  it("hides Obsidian comments in view mode but preserves them in edit mode and code", () => {
    const markdown = [
      "Visible text %% private note %% after text",
      "",
      "%%",
      "standalone private note",
      "%%",
      "",
      "Line after comment",
      "`%% inline code %%`",
      "~~~md",
      "%% fenced code %%",
      "~~~",
      "",
      "    %% indented code %%",
    ].join("\n");
    mocks.entryContent = markdown;

    render(<DailyEntryView selectedDate={new Date(2026, 0, 15)} />);

    const renderedEntry = screen.getByTestId("editor-content");
    expect(renderedEntry).toHaveTextContent("Visible text");
    expect(renderedEntry).toHaveTextContent("after text");
    expect(renderedEntry).not.toHaveTextContent("private note");
    expect(renderedEntry).toHaveTextContent("%% inline code %%");
    expect(renderedEntry).toHaveTextContent("%% fenced code %%");
    expect(renderedEntry).toHaveTextContent("%% indented code %%");
    expect(screen.getByTestId("journal-editor")).toHaveValue(
      [
        "Visible text after text",
        "",
        "Line after comment",
        "`%% inline code %%`",
        "~~~md",
        "%% fenced code %%",
        "~~~",
        "",
        "    %% indented code %%",
      ].join("\n"),
    );

    fireEvent.click(screen.getByText("Edit"));

    expect(screen.getByTestId("journal-editor")).toHaveValue(markdown);
  });

  it("collapses blank lines around consecutive comment only lines in view mode", () => {
    mocks.entryContent = [
      "# Heading",
      "",
      "<!-- This is a comment -->",
      "",
      "<!-- This is a comment -->",
      "",
      "<!-- This is a comment -->",
      "",
      "This is regular text",
    ].join("\n");

    render(<DailyEntryView selectedDate={new Date(2026, 0, 15)} />);

    expect(screen.getByTestId("journal-editor")).toHaveValue(
      "# Heading\n\nThis is regular text",
    );
  });

  it("switches to edit mode when Edit button is clicked", () => {
    render(<DailyEntryView selectedDate={new Date(2026, 0, 15)} />);

    fireEvent.click(screen.getByText("Edit"));

    expect(screen.getByTestId("editor-content")).toBeInTheDocument();
  });

  it("attaches Markdown shortcuts only to the editable daily entry", () => {
    mocks.entryContent = "A daily entry";
    render(<DailyEntryView selectedDate={new Date(2026, 0, 15)} />);

    expect(screen.getByTestId("journal-editor")).toHaveAttribute(
      "data-extension-count",
      "1",
    );

    fireEvent.click(screen.getByText("Edit"));

    expect(screen.getByTestId("journal-editor")).toHaveAttribute(
      "data-extension-count",
      "2",
    );
  });

  it("enters edit mode on preview double click until View is clicked", () => {
    mocks.entryContent = "Journal entry";
    render(<DailyEntryView selectedDate={new Date(2026, 0, 15)} />);

    fireEvent.doubleClick(screen.getByTestId("editor-content"));

    expect(screen.getByText("View")).toBeInTheDocument();

    fireEvent.doubleClick(screen.getByTestId("journal-editor"));

    expect(screen.getByText("View")).toBeInTheDocument();
    expect(mocks.saveEntry).not.toHaveBeenCalled();

    fireEvent.click(screen.getByText("View"));

    expect(screen.getByText("Edit")).toBeInTheDocument();
  });

  it("keeps the clicked position and editor scroll when entering edit mode", async () => {
    mocks.entryContent = "A journal entry with enough text to place a caret.";
    const previewView = {
      posAtCoords: vi.fn(() => 12),
      scrollDOM: { scrollTop: 180 },
    } as unknown as EditorView;
    const staleEditingView = {
      posAtCoords: vi.fn(() => 7),
      scrollDOM: { scrollTop: 0 },
      state: { doc: { length: mocks.entryContent.length } },
      dispatch: vi.fn(),
      focus: vi.fn(),
    } as unknown as EditorView;
    const editingView = {
      posAtCoords: vi.fn(() => 18),
      coordsAtPos: vi.fn(() => ({ top: 210 })),
      scrollDOM: { scrollTop: 0 },
      state: { doc: { length: mocks.entryContent.length } },
      dispatch: vi.fn(),
      focus: vi.fn(),
    } as unknown as EditorView;
    const findEditorView = vi
      .spyOn(EditorView, "findFromDOM")
      .mockReturnValueOnce(previewView)
      .mockReturnValueOnce(staleEditingView)
      .mockReturnValueOnce(editingView);
    const scrollTo = vi.spyOn(window, "scrollTo");

    render(<DailyEntryView selectedDate={new Date(2026, 0, 15)} />);

    fireEvent.doubleClick(screen.getByTestId("editor-content"), {
      clientX: 36,
      clientY: 72,
    });

    await waitFor(() => expect(editingView.dispatch).toHaveBeenCalled());

    expect(findEditorView).toHaveBeenCalledTimes(3);
    expect(previewView.posAtCoords).toHaveBeenCalledWith({ x: 36, y: 72 });
    expect(staleEditingView.posAtCoords).not.toHaveBeenCalled();
    expect(staleEditingView.dispatch).not.toHaveBeenCalled();
    expect(staleEditingView.focus).not.toHaveBeenCalled();
    expect(editingView.posAtCoords).not.toHaveBeenCalled();
    expect(editingView.coordsAtPos).toHaveBeenCalledWith(12);
    expect(editingView.dispatch).toHaveBeenCalledWith({
      selection: EditorSelection.cursor(12),
    });
    expect(editingView.focus).toHaveBeenCalledOnce();
    expect(editingView.scrollDOM.scrollTop).toBe(180);
    expect(scrollTo).toHaveBeenNthCalledWith(1, {
      left: window.scrollX,
      top: window.scrollY,
      behavior: "instant",
    });
    expect(scrollTo).toHaveBeenNthCalledWith(2, {
      left: window.scrollX,
      top: window.scrollY + 138,
      behavior: "instant",
    });
  });

  it.each([
    {
      name: "HTML comment block",
      source: "Before comment\n\n<!-- note -->\n\nText after comment",
      visible: "Before comment\n\nText after comment",
    },
    {
      name: "inline Obsidian comment",
      source: "Before comment %% note %% Text after comment",
      visible: "Before comment Text after comment",
    },
  ])(
    "maps the clicked position past an $name to the Markdown source",
    async ({ source, visible }) => {
      mocks.entryContent = source;
      const visiblePosition = visible.indexOf("after") + 2;
      const sourcePosition = source.indexOf("after") + 2;
      const previewView = {
        posAtCoords: vi.fn(() => visiblePosition),
        scrollDOM: { scrollTop: 0 },
      } as unknown as EditorView;
      const staleEditingView = {
        posAtCoords: vi.fn(() => visiblePosition),
        scrollDOM: { scrollTop: 0 },
      } as unknown as EditorView;
      const editingView = {
        posAtCoords: vi.fn(() => visiblePosition),
        coordsAtPos: vi.fn(() => ({ top: 72 })),
        scrollDOM: { scrollTop: 0 },
        state: { doc: { length: mocks.entryContent.length } },
        dispatch: vi.fn(),
        focus: vi.fn(),
      } as unknown as EditorView;
      vi.spyOn(EditorView, "findFromDOM")
        .mockReturnValueOnce(previewView)
        .mockReturnValueOnce(staleEditingView)
        .mockReturnValueOnce(editingView);

      render(<DailyEntryView selectedDate={new Date(2026, 0, 15)} />);

      fireEvent.doubleClick(screen.getByTestId("editor-content"), {
        clientX: 36,
        clientY: 72,
      });

      await waitFor(() =>
        expect(editingView.dispatch).toHaveBeenCalledWith({
          selection: EditorSelection.cursor(sourcePosition),
        }),
      );
    },
  );

  it("keeps the editor minimum height when switching to edit mode", () => {
    mocks.entryContent = "Journal entry";
    render(<DailyEntryView selectedDate={new Date(2026, 0, 15)} />);

    const editorCard = screen
      .getByTestId("editor-content")
      .closest(".rounded-lg");

    expect(editorCard).toHaveClass("min-h-[200px]");

    fireEvent.doubleClick(screen.getByTestId("editor-content"));

    expect(screen.getByTestId("editor-content").closest(".rounded-lg")).toBe(
      editorCard,
    );
    expect(editorCard).toHaveClass("min-h-[200px]");
  });

  it("switches to view mode when View button is clicked", () => {
    render(<DailyEntryView selectedDate={new Date(2026, 0, 15)} />);

    fireEvent.click(screen.getByText("Edit"));

    expect(screen.getByText("View")).toBeInTheDocument();
  });

  it("does not render a saving indicator while content is waiting to save", () => {
    vi.useFakeTimers();
    render(<DailyEntryView selectedDate={new Date(2026, 0, 15)} />);

    fireEvent.click(screen.getByText("Edit"));
    fireEvent.change(screen.getByTestId("journal-editor"), {
      target: { value: "A journal entry" },
    });

    expect(screen.queryByText("Saving...")).not.toBeInTheDocument();
  });

  it("saves journal changes after one second of inactivity", () => {
    vi.useFakeTimers();
    render(<DailyEntryView selectedDate={new Date(2026, 0, 15)} />);

    fireEvent.click(screen.getByText("Edit"));
    fireEvent.change(screen.getByTestId("journal-editor"), {
      target: { value: "A journal entry" },
    });

    act(() => vi.advanceTimersByTime(999));
    expect(mocks.saveEntry).not.toHaveBeenCalled();

    act(() => vi.advanceTimersByTime(1));
    expect(mocks.saveEntry).toHaveBeenCalledWith(
      "2026-01-15",
      "A journal entry",
    );
  });

  it("renders the stats toggle button", () => {
    render(<DailyEntryView selectedDate={new Date(2026, 0, 15)} />);

    const statsButton = screen.getByText("Focus Stats").closest("button");
    expect(statsButton).toBeInTheDocument();
  });
});
