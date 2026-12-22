import { Badge } from "@/components/ui";
import DistractionReasonEditor from "@/features/countdown-timer/components/DistractionReasonEditor";
import {
  useDistractionLogs,
  useTrackedIntervals,
} from "@/features/countdown-timer/stores/session-history-store";
import {
  getDistractionReasonSummary,
  getIdleIntervalRowsForDay,
} from "@/features/countdown-timer/utils/distraction-logs";
import { formatElapsedTime } from "@/utils/formatting";
import { format } from "date-fns";
import { useEffect, useMemo, useState } from "react";
import { MdExpandLess, MdExpandMore } from "react-icons/md";

const IdleIntervals = ({ selectedDate }: { selectedDate: Date }) => {
  const intervals = useTrackedIntervals();
  const logs = useDistractionLogs();
  const [now, setNow] = useState(Date.now());
  const [isOpen, setIsOpen] = useState(false);
  const dayStart = new Date(
    selectedDate.getFullYear(),
    selectedDate.getMonth(),
    selectedDate.getDate(),
  ).getTime();
  const dayEnd = new Date(
    selectedDate.getFullYear(),
    selectedDate.getMonth(),
    selectedDate.getDate() + 1,
  ).getTime();
  const hasOpenIdleInterval = intervals.some(
    (interval) => interval.kind === "idle" && interval.endedAt === null,
  );

  useEffect(() => {
    if (!hasOpenIdleInterval) return;
    const timerId = window.setInterval(() => setNow(Date.now()), 1_000);
    return () => window.clearInterval(timerId);
  }, [hasOpenIdleInterval]);

  const rows = useMemo(
    () => getIdleIntervalRowsForDay(intervals, logs, selectedDate, now),
    [intervals, logs, now, selectedDate],
  );
  const reasonSummary = useMemo(
    () => getDistractionReasonSummary(intervals, logs, dayStart, dayEnd, now),
    [dayEnd, dayStart, intervals, logs, now],
  );

  return (
    <section
      aria-labelledby="journal-idle-intervals-heading"
      className="bg-base-100 border-base-300 rounded-box my-4 overflow-hidden border shadow-sm transition-colors duration-500"
    >
      <h3 id="journal-idle-intervals-heading">
        <button
          type="button"
          aria-controls="journal-idle-intervals-content"
          aria-expanded={isOpen}
          className="hover:bg-base-200/50 text-base-content focus-visible:outline-primary flex w-full items-center justify-between p-3 text-left transition-colors focus-visible:outline-2 focus-visible:outline-offset-2"
          onClick={() => setIsOpen((open) => !open)}
        >
          <span className="truncate text-sm font-medium">Idle Intervals</span>
          {isOpen ? (
            <MdExpandLess size={20} aria-hidden="true" />
          ) : (
            <MdExpandMore size={20} aria-hidden="true" />
          )}
        </button>
      </h3>

      <div
        id="journal-idle-intervals-content"
        hidden={!isOpen}
        className="border-base-300 border-t p-4"
      >
        <div className="space-y-5">
          <p className="text-base-content/70 text-sm">
            Review the time that overlaps this day and add the reasons you
            remember.
          </p>

          {rows.length === 0 ? (
            <p className="border-base-300 text-base-content/70 rounded-box border border-dashed p-4 text-sm">
              No idle intervals overlapped this day.
            </p>
          ) : (
            <ol className="space-y-4">
              {rows.map((row) => {
                const intervalEnd = row.interval.endedAt ?? now;
                const endLabel = row.interval.endedAt
                  ? format(new Date(intervalEnd), "MMM d, p")
                  : "Open now";

                return (
                  <li
                    key={row.interval.id}
                    className="border-base-300 rounded-box border p-4"
                  >
                    <article className="space-y-3">
                      <header className="flex flex-wrap items-start justify-between gap-3">
                        <div>
                          <h4 className="text-base-content font-medium">
                            <time
                              dateTime={new Date(
                                row.interval.startedAt,
                              ).toISOString()}
                            >
                              {format(
                                new Date(row.interval.startedAt),
                                "MMM d, p",
                              )}
                            </time>
                            {" to "}
                            {row.interval.endedAt ? (
                              <time
                                dateTime={new Date(intervalEnd).toISOString()}
                              >
                                {endLabel}
                              </time>
                            ) : (
                              <span>{endLabel}</span>
                            )}
                          </h4>
                          <p
                            className="text-base-content/60 mt-1 text-sm"
                            aria-live="off"
                          >
                            {formatElapsedTime(row.durationSeconds)} within this
                            day
                          </p>
                        </div>
                        {row.logs.length > 0 && (
                          <div
                            aria-label="Logged distraction reasons"
                            className="flex flex-wrap gap-2"
                          >
                            {row.logs.map((log) => (
                              <Badge key={log.id} color="primary" size="sm">
                                {
                                  reasonSummary.find(
                                    (reason) =>
                                      reason.reasonCode === log.reasonCode,
                                  )?.label
                                }
                              </Badge>
                            ))}
                          </div>
                        )}
                      </header>

                      <details className="group">
                        <summary
                          id={`idle-interval-reasons-${row.interval.id}`}
                          className="btn btn-ghost min-h-11 w-full justify-start px-2 text-left"
                        >
                          Add or Edit Reasons ({row.logs.length})
                        </summary>
                        <div className="border-base-300 rounded-box mt-3 border p-4">
                          <DistractionReasonEditor
                            intervalId={row.interval.id}
                            logs={row.logs}
                            onRemoved={() =>
                              document
                                .getElementById(
                                  `idle-interval-reasons-${row.interval.id}`,
                                )
                                ?.focus()
                            }
                          />
                        </div>
                      </details>
                    </article>
                  </li>
                );
              })}
            </ol>
          )}

          {reasonSummary.length === 0 ? (
            <div className="border-base-300 rounded-box border border-dashed p-4">
              <h4 className="text-base-content font-medium">
                No Reasons Recorded for This Day Yet
              </h4>
              <p className="text-base-content/70 mt-1 text-sm">
                Add a reason to an interval above to start a daily pattern
                review.
              </p>
            </div>
          ) : (
            <div className="space-y-3">
              <div>
                <h4 className="text-base-content font-semibold">
                  Associated Time by Reason
                </h4>
                <p className="text-base-content/70 mt-1 text-sm">
                  Each selected reason receives the full interval overlap, so
                  these times can overlap.
                </p>
              </div>
              <ol className="divide-base-300 divide-y">
                {reasonSummary.map((summary) => (
                  <li
                    key={summary.reasonCode}
                    className="flex flex-wrap items-center justify-between gap-2 py-3 first:pt-0 last:pb-0"
                  >
                    <span className="text-base-content font-medium">
                      {summary.label}
                    </span>
                    <span className="text-base-content/70 text-sm">
                      {summary.occurrenceCount}{" "}
                      {summary.occurrenceCount === 1 ? "interval" : "intervals"}
                      {" · "}
                      {formatElapsedTime(summary.durationSeconds)} associated
                    </span>
                  </li>
                ))}
              </ol>
            </div>
          )}
        </div>
      </div>
    </section>
  );
};

export default IdleIntervals;
