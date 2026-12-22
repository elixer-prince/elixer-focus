import { useJournalStore } from "@/features/journal/stores/journal-store";
import {
  getSessionsByDay,
  getSessionCountsByType,
  useGetTotalFocusTime,
} from "@/features/countdown-timer/stores/session-history-store";
import useTrackedTimeTotalsForRanges from "@/features/countdown-timer/hooks/useTrackedTimeTotals";
import IdleIntervals from "@/features/journal/components/DailyEntry/IdleIntervals";
import { getJournalTimeTotalsForRange } from "@/features/journal/utils/journal-time-totals";
import { formatElapsedTime } from "@/utils/formatting";
import { Badge, Button } from "@/components/ui";
import { EditorSelection } from "@codemirror/state";
import { markdownLanguage } from "@codemirror/lang-markdown";
import { EditorView } from "@codemirror/view";
import { format } from "date-fns";
import {
  AtomicCodeMirrorEditor,
  type AtomicCodeMirrorEditorHandle,
} from "@atomic-editor/editor";
import "@atomic-editor/editor/styles.css";
import {
  findObsidianCommentRanges,
  obsidianCommentHighlight,
} from "./obsidian-comment-highlight";
import { journalKeyboardShortcuts } from "./markdown-shortcuts";
import {
  useEffect,
  useMemo,
  useRef,
  useState,
  type MouseEvent as ReactMouseEvent,
} from "react";
import {
  MdEdit,
  MdExpandLess,
  MdExpandMore,
  MdVisibility,
} from "react-icons/md";
type DailyEntryViewProps = {
  selectedDate: Date;
};

type PendingDoubleClick = {
  clientX: number;
  clientY: number;
  editorScrollTop: number;
  position: number | null;
  scrollX: number;
  scrollY: number;
};

const editorExtensions = [obsidianCommentHighlight];
const editableEditorExtensions = [
  obsidianCommentHighlight,
  journalKeyboardShortcuts,
];

type MappedText = {
  text: string;
  sourcePositions: number[];
};

const sliceMappedText = (text: MappedText, from: number, to: number) => ({
  text: text.text.slice(from, to),
  sourcePositions: text.sourcePositions.slice(from, to),
});

const concatMappedText = (...parts: MappedText[]): MappedText => ({
  text: parts.map((part) => part.text).join(""),
  sourcePositions: parts.flatMap((part) => part.sourcePositions),
});

const repeatMappedText = (text: MappedText, count: number): MappedText => ({
  text: text.text.repeat(count),
  sourcePositions: Array.from(
    { length: count },
    () => text.sourcePositions,
  ).flat(),
});

const mapViewPositionToSource = (
  viewPosition: number,
  sourcePositions: number[],
  sourceLength: number,
) => {
  const boundedPosition = Math.max(
    0,
    Math.min(viewPosition, sourcePositions.length),
  );
  const sourcePosition =
    sourcePositions[boundedPosition] ??
    (sourcePositions.at(-1) !== undefined
      ? sourcePositions.at(-1)! + 1
      : sourceLength);

  return Math.max(0, Math.min(sourcePosition, sourceLength));
};

const stripMarkdownComments = (markdown: string): MappedText => {
  const commentRanges: { from: number; to: number }[] = [];
  const codeRanges: { from: number; to: number }[] = [];

  markdownLanguage.parser.parse(markdown).iterate({
    enter: (node) => {
      if (node.name === "Comment" || node.name === "CommentBlock") {
        commentRanges.push({ from: node.from, to: node.to });
      }
      if (
        node.name === "CodeBlock" ||
        node.name === "FencedCode" ||
        node.name === "InlineCode"
      ) {
        codeRanges.push({ from: node.from, to: node.to });
      }
    },
  });

  commentRanges.push(
    ...findObsidianCommentRanges(markdown, [...commentRanges, ...codeRanges]),
  );

  const mergedCommentRanges = commentRanges
    .sort((first, second) => first.from - second.from)
    .reduce<{ from: number; to: number }[]>((ranges, range) => {
      const previousRange = ranges[ranges.length - 1];
      if (previousRange && range.from <= previousRange.to) {
        previousRange.to = Math.max(previousRange.to, range.to);
      } else {
        ranges.push({ ...range });
      }
      return ranges;
    }, []);

  let placeholder = "\0";
  while (markdown.includes(placeholder)) placeholder += "\0";

  const contentParts: MappedText[] = [];
  let cursor = 0;
  for (const { from, to } of mergedCommentRanges) {
    contentParts.push({
      text: markdown.slice(cursor, from),
      sourcePositions: Array.from(
        { length: from - cursor },
        (_, index) => cursor + index,
      ),
    });
    contentParts.push({
      text: placeholder,
      sourcePositions: Array.from({ length: placeholder.length }, () => from),
    });
    cursor = to;
  }
  contentParts.push({
    text: markdown.slice(cursor),
    sourcePositions: Array.from(
      { length: markdown.length - cursor },
      (_, index) => cursor + index,
    ),
  });
  const contentWithPlaceholders = concatMappedText(...contentParts);

  const lineRows: { line: MappedText; separator: MappedText }[] = [];
  const lineSeparator = /\r\n|\n|\r/g;
  let lineStart = 0;
  let match: RegExpExecArray | null;
  while ((match = lineSeparator.exec(contentWithPlaceholders.text)) !== null) {
    lineRows.push({
      line: sliceMappedText(contentWithPlaceholders, lineStart, match.index),
      separator: sliceMappedText(
        contentWithPlaceholders,
        match.index,
        match.index + match[0].length,
      ),
    });
    lineStart = match.index + match[0].length;
  }
  lineRows.push({
    line: sliceMappedText(
      contentWithPlaceholders,
      lineStart,
      contentWithPlaceholders.text.length,
    ),
    separator: { text: "", sourcePositions: [] },
  });

  const isCommentOnlyLine = (line: string) =>
    line.includes(placeholder) &&
    line.replaceAll(placeholder, "").trim() === "";
  const isBlankLine = (line: string) => line.trim() === "";
  const visibleRows: typeof lineRows = [];
  for (let index = 0; index < lineRows.length; ) {
    if (
      !isBlankLine(lineRows[index].line.text) &&
      !isCommentOnlyLine(lineRows[index].line.text)
    ) {
      visibleRows.push(lineRows[index]);
      index += 1;
      continue;
    }

    let end = index;
    let hasComment = false;
    let hasBlankLine = false;
    while (
      end < lineRows.length &&
      (isBlankLine(lineRows[end].line.text) ||
        isCommentOnlyLine(lineRows[end].line.text))
    ) {
      hasComment ||= isCommentOnlyLine(lineRows[end].line.text);
      hasBlankLine ||= isBlankLine(lineRows[end].line.text);
      end += 1;
    }

    if (!hasComment) {
      visibleRows.push(...lineRows.slice(index, end));
      index = end;
      continue;
    }

    const previousRow = visibleRows[visibleRows.length - 1];
    const nextRow = lineRows[end];
    if (previousRow && nextRow) {
      const lineBreak = (previousRow.separator.text && previousRow.separator) ||
        lineRows.slice(index, end).find((row) => row.separator.text)
          ?.separator ||
        (nextRow.separator.text && nextRow.separator) || {
          text: "\n",
          sourcePositions: [nextRow.line.sourcePositions[0] ?? markdown.length],
        };
      previousRow.separator = repeatMappedText(lineBreak, hasBlankLine ? 2 : 1);
    } else if (previousRow) {
      previousRow.separator = { text: "", sourcePositions: [] };
    }
    index = end;
  }

  const contentWithoutCommentLines = concatMappedText(
    ...visibleRows.flatMap(({ line, separator }) => [line, separator]),
  );
  const commentParts: MappedText[] = [];
  let partStart = 0;
  let commentPosition = contentWithoutCommentLines.text.indexOf(placeholder);
  while (commentPosition !== -1) {
    commentParts.push(
      sliceMappedText(contentWithoutCommentLines, partStart, commentPosition),
    );
    partStart = commentPosition + placeholder.length;
    commentPosition = contentWithoutCommentLines.text.indexOf(
      placeholder,
      partStart,
    );
  }
  commentParts.push(
    sliceMappedText(
      contentWithoutCommentLines,
      partStart,
      contentWithoutCommentLines.text.length,
    ),
  );

  let content = commentParts[0] ?? { text: "", sourcePositions: [] };
  for (const part of commentParts.slice(1)) {
    const leftWhitespace = content.text.match(/[ \t]+$/)?.[0] ?? "";
    const rightWhitespace = part.text.match(/^[ \t]+/)?.[0] ?? "";
    const beforeComment = sliceMappedText(
      content,
      0,
      content.text.length - leftWhitespace.length,
    );
    const afterComment = sliceMappedText(
      part,
      rightWhitespace.length,
      part.text.length,
    );
    const hasTextBefore =
      beforeComment.text.length > 0 && !/[\r\n]$/.test(beforeComment.text);
    const hasTextAfter =
      afterComment.text.length > 0 && !/^[\r\n]/.test(afterComment.text);
    const separator =
      hasTextBefore &&
      hasTextAfter &&
      (leftWhitespace.length > 0 || rightWhitespace.length > 0)
        ? {
            text: " ",
            sourcePositions: [
              afterComment.sourcePositions[0] ??
                beforeComment.sourcePositions.at(-1) ??
                markdown.length,
            ],
          }
        : { text: "", sourcePositions: [] };

    content = concatMappedText(beforeComment, separator, afterComment);
  }

  return content;
};

const DailyEntryView = ({ selectedDate }: DailyEntryViewProps) => {
  const dateStr = format(selectedDate, "yyyy-MM-dd");
  const [statsOpen, setStatsOpen] = useState(false);
  const [isEditing, setIsEditing] = useState(false);
  const previewEditorHandleRef = useRef<AtomicCodeMirrorEditorHandle | null>(
    null,
  );
  const editableEditorHandleRef = useRef<AtomicCodeMirrorEditorHandle | null>(
    null,
  );
  const pendingDoubleClickRef = useRef<PendingDoubleClick | null>(null);
  const debounceTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  // Track which date we've created an entry for, to avoid re-creating
  const entryCreatedDateRef = useRef<string | null>(null);

  // Session stats for this day
  const sessions = getSessionsByDay(selectedDate);
  const dayStart = new Date(
    selectedDate.getFullYear(),
    selectedDate.getMonth(),
    selectedDate.getDate(),
  ).getTime();
  const dayEnd = new Date(
    selectedDate.getFullYear(),
    selectedDate.getMonth(),
    selectedDate.getDate(),
    23,
    59,
    59,
    999,
  ).getTime();
  const focusTime = useGetTotalFocusTime(dayStart, dayEnd);
  const sessionCounts = getSessionCountsByType(dayStart, dayEnd);
  const trackedRanges = useMemo(
    () => [{ start: dayStart, end: dayEnd + 1 }],
    [dayStart, dayEnd],
  );
  const [trackedTotals] = useTrackedTimeTotalsForRanges(trackedRanges);
  const journalTimeTotals = getJournalTimeTotalsForRange(
    sessions,
    focusTime,
    trackedTotals,
    dayStart,
    dayEnd + 1,
  );
  const hasTrackedStats =
    trackedTotals.idleSeconds > 0 ||
    Object.values(trackedTotals.overrunBySessionType).some(
      (seconds) => seconds > 0,
    );
  const hasStats = sessions.length > 0 || focusTime > 0 || hasTrackedStats;

  // Refs for stable access in effects
  const dateStrRef = useRef(dateStr);
  dateStrRef.current = dateStr;

  // Create entry when clicking a day with no entry
  useEffect(() => {
    if (entryCreatedDateRef.current === dateStr) return;
    entryCreatedDateRef.current = dateStr;
    const entry = useJournalStore.getState().getEntryByDate(dateStr);
    if (!entry) {
      useJournalStore.getState().saveEntry(dateStr, "");
    }
  }, [dateStr]);

  // Get current entry content for the editor
  const entryContent =
    useJournalStore.getState().getEntryByDate(dateStr)?.content || "";
  const viewDocument = useMemo(
    () => stripMarkdownComments(entryContent),
    [entryContent],
  );
  const viewContent = viewDocument.text;

  // Sync content when date changes
  useEffect(() => {
    // date change tracked by entryCreatedDateRef
  }, [dateStr]);

  const handleMarkdownChange = (value: string) => {
    if (debounceTimer.current) clearTimeout(debounceTimer.current);
    debounceTimer.current = setTimeout(() => {
      useJournalStore.getState().saveEntry(dateStrRef.current, value);
    }, 1000);
  };

  const handlePreviewDoubleClick = (event: ReactMouseEvent<HTMLDivElement>) => {
    const contentDOM = previewEditorHandleRef.current?.getContentDOM();
    const previewView = contentDOM ? EditorView.findFromDOM(contentDOM) : null;
    const coordinates = { x: event.clientX, y: event.clientY };
    const previewPosition = previewView?.posAtCoords(coordinates) ?? null;

    pendingDoubleClickRef.current = previewView
      ? {
          clientX: event.clientX,
          clientY: event.clientY,
          editorScrollTop: previewView.scrollDOM.scrollTop,
          position:
            previewPosition === null
              ? null
              : mapViewPositionToSource(
                  previewPosition,
                  viewDocument.sourcePositions,
                  entryContent.length,
                ),
          scrollX: window.scrollX,
          scrollY: window.scrollY,
        }
      : null;

    setIsEditing(true);
  };

  useEffect(() => {
    const pendingDoubleClick = pendingDoubleClickRef.current;
    if (!isEditing || !pendingDoubleClick) return;

    const contentDOM = editableEditorHandleRef.current?.getContentDOM();
    window.scrollTo({
      left: pendingDoubleClick.scrollX,
      top: pendingDoubleClick.scrollY,
      behavior: "instant",
    });

    const editorView = contentDOM ? EditorView.findFromDOM(contentDOM) : null;
    if (editorView) {
      editorView.scrollDOM.scrollTop = pendingDoubleClick.editorScrollTop;
    }

    const focusFrame = window.requestAnimationFrame(() => {
      const currentContentDOM =
        editableEditorHandleRef.current?.getContentDOM();
      const currentEditorView = currentContentDOM
        ? EditorView.findFromDOM(currentContentDOM)
        : null;
      if (!currentEditorView) {
        pendingDoubleClickRef.current = null;
        return;
      }

      currentEditorView.scrollDOM.scrollTop =
        pendingDoubleClick.editorScrollTop;

      const position =
        pendingDoubleClick.position ??
        currentEditorView.posAtCoords({
          x: pendingDoubleClick.clientX,
          y: pendingDoubleClick.clientY,
        });
      const boundedPosition =
        position === null
          ? null
          : Math.max(0, Math.min(position, currentEditorView.state.doc.length));
      if (boundedPosition !== null) {
        currentEditorView.dispatch({
          selection: EditorSelection.cursor(boundedPosition),
        });
        currentEditorView.focus();
      }

      currentEditorView.scrollDOM.scrollTop =
        pendingDoubleClick.editorScrollTop;
      const caretCoordinates =
        boundedPosition === null
          ? null
          : currentEditorView.coordsAtPos(boundedPosition);
      window.scrollTo({
        left: pendingDoubleClick.scrollX,
        top: caretCoordinates
          ? window.scrollY + caretCoordinates.top - pendingDoubleClick.clientY
          : pendingDoubleClick.scrollY,
        behavior: "instant",
      });
      pendingDoubleClickRef.current = null;
    });

    return () => window.cancelAnimationFrame(focusFrame);
  }, [isEditing]);

  const formattedDate = format(selectedDate, "EEEE, MMMM d, yyyy");

  return (
    <div className="daily-entry bg-base-100 rounded-box p-6 shadow-sm transition-colors duration-500">
      <div className="mb-4 flex items-center justify-between">
        <h2 className="text-base-content text-xl font-semibold">
          {formattedDate}
        </h2>
        <div className="flex items-center gap-2">
          <Button
            size="sm"
            color={isEditing ? "primary" : "ghost"}
            onClick={() => setIsEditing(!isEditing)}
          >
            {isEditing ? (
              <>
                <MdVisibility size={16} className="mr-1" />
                View
              </>
            ) : (
              <>
                <MdEdit size={16} className="mr-1" />
                Edit
              </>
            )}
          </Button>
        </div>
      </div>

      {/* Collapsible Stats */}
      <div className="border-base-300 mb-4 overflow-hidden rounded-lg border transition-colors duration-500">
        <button
          type="button"
          aria-controls="journal-focus-stats-content"
          aria-expanded={statsOpen}
          className="hover:bg-base-200/50 flex w-full items-center justify-between p-3 transition-colors"
          onClick={() => setStatsOpen(!statsOpen)}
        >
          <span className="text-base-content truncate text-sm font-medium">
            Focus Stats
          </span>
          {statsOpen ? (
            <MdExpandLess size={20} aria-hidden="true" />
          ) : (
            <MdExpandMore size={20} aria-hidden="true" />
          )}
        </button>

        <div
          id="journal-focus-stats-content"
          hidden={!statsOpen}
          className="border-base-300 border-t p-4"
        >
          {hasStats ? (
            <>
              <div className="mb-3 grid grid-cols-2 gap-4">
                <div>
                  <span className="text-base-content/60 text-sm">
                    Total Focus Time
                  </span>
                  <p className="text-primary text-2xl font-bold break-words">
                    {formatElapsedTime(journalTimeTotals.focusSeconds)}
                  </p>
                </div>
                <div>
                  <span className="text-base-content/60 text-sm">
                    Total Break Time
                  </span>
                  <p className="text-secondary text-2xl font-bold break-words">
                    {formatElapsedTime(journalTimeTotals.breakSeconds)}
                  </p>
                </div>
                <div>
                  <span className="text-base-content/60 text-sm">
                    Idle Time
                  </span>
                  <p className="text-base-content text-2xl font-bold break-words">
                    {formatElapsedTime(journalTimeTotals.idleSeconds)}
                  </p>
                </div>
              </div>
              {journalTimeTotals.capped && (
                <p
                  role="status"
                  className="bg-base-200 text-base-content mb-3 rounded-lg p-3 text-sm transition-colors duration-500"
                >
                  <strong>Capped totals.</strong> Saved time exceeded the daily
                  limit. The displayed Focus, Break, and Idle split may not
                  match the original time allocation.
                </p>
              )}
              <div className="flex flex-wrap gap-2">
                {sessionCounts.Focus > 0 && (
                  <Badge color="primary" size="sm">
                    {sessionCounts.Focus} Focus
                    {sessionCounts.Focus !== 1 ? "es" : ""}
                  </Badge>
                )}
                {sessionCounts["Short Break"] > 0 && (
                  <Badge color="secondary" size="sm">
                    {sessionCounts["Short Break"]} Short Break
                    {sessionCounts["Short Break"] !== 1 ? "s" : ""}
                  </Badge>
                )}
                {sessionCounts["Long Break"] > 0 && (
                  <Badge color="accent" size="sm">
                    {sessionCounts["Long Break"]} Long Break
                    {sessionCounts["Long Break"] !== 1 ? "s" : ""}
                  </Badge>
                )}
              </div>
              {Object.entries(trackedTotals.overrunBySessionType).some(
                ([, seconds]) => seconds > 0,
              ) && (
                <div className="mt-3">
                  <p className="text-base-content/60 mb-2 text-sm">
                    Overrun by session type
                  </p>
                  <div className="flex flex-wrap gap-2">
                    {(["Focus", "Short Break", "Long Break"] as const).map(
                      (sessionType) => {
                        const seconds =
                          trackedTotals.overrunBySessionType[sessionType];
                        if (seconds === 0) return null;
                        return (
                          <Badge key={sessionType} color="error" size="sm">
                            {sessionType}: {formatElapsedTime(seconds)}
                          </Badge>
                        );
                      },
                    )}
                  </div>
                </div>
              )}
            </>
          ) : (
            <p className="text-base-content/40 text-sm italic">
              No sessions completed today yet.
            </p>
          )}
        </div>
      </div>

      {/* Markdown Editor / View */}
      <div className="border-base-300 bg-base-100 min-h-[200px] rounded-lg border transition-colors duration-500">
        {isEditing ? (
          <AtomicCodeMirrorEditor
            documentId={dateStr}
            markdownSource={entryContent}
            onMarkdownChange={handleMarkdownChange}
            editorHandleRef={editableEditorHandleRef}
            extensions={editableEditorExtensions}
          />
        ) : (
          <div
            onDoubleClick={entryContent ? handlePreviewDoubleClick : undefined}
          >
            {entryContent ? (
              <AtomicCodeMirrorEditor
                documentId={`${dateStr}-view`}
                markdownSource={viewContent}
                readOnly={true}
                editorHandleRef={previewEditorHandleRef}
                extensions={editorExtensions}
              />
            ) : (
              <div className="p-4">
                <p className="text-base-content/40 py-8 text-center text-sm italic">
                  Click Edit to start writing your journal entry.
                </p>
              </div>
            )}
          </div>
        )}
      </div>

      <IdleIntervals selectedDate={selectedDate} />
    </div>
  );
};

export default DailyEntryView;
