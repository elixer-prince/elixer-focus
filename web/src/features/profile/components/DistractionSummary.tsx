import {
  useDistractionLogs,
  useTrackedIntervals,
} from "@/features/countdown-timer/stores/session-history-store";
import { getDistractionReasonSummary } from "@/features/countdown-timer/utils/distraction-logs";
import { formatElapsedTime } from "@/utils/formatting";
import { useEffect, useMemo, useState } from "react";
import { MdOutlineTimelapse } from "react-icons/md";

const DistractionSummary = () => {
  const intervals = useTrackedIntervals();
  const logs = useDistractionLogs();
  const [now, setNow] = useState(Date.now());
  const hasOpenIdleInterval = intervals.some(
    (interval) => interval.kind === "idle" && interval.endedAt === null,
  );

  useEffect(() => {
    if (!hasOpenIdleInterval) return;
    const timerId = window.setInterval(() => setNow(Date.now()), 1_000);
    return () => window.clearInterval(timerId);
  }, [hasOpenIdleInterval]);

  const summary = useMemo(
    () =>
      getDistractionReasonSummary(
        intervals,
        logs,
        Number.NEGATIVE_INFINITY,
        now,
        now,
      ),
    [intervals, logs, now],
  );

  return (
    <section
      aria-labelledby="profile-distraction-summary-heading"
      className="bg-base-100 border-base-300 rounded-box space-y-5 border p-6 shadow-sm transition-colors duration-500"
    >
      <header>
        <h2
          id="profile-distraction-summary-heading"
          className="text-base-content text-xl font-semibold"
        >
          Idle Reason Patterns
        </h2>
        <p className="text-base-content/70 mt-1 text-sm">
          See how often each reason appears and its associated idle time. Times
          can overlap when an interval has more than one reason.
        </p>
      </header>

      {summary.length === 0 ? (
        <div className="border-base-300 rounded-box border border-dashed p-6 text-center">
          <MdOutlineTimelapse
            aria-hidden="true"
            className="text-base-content/40 mx-auto mb-2 size-7"
          />
          <h3 className="text-base-content font-medium">
            No Distraction Reasons Yet
          </h3>
          <p className="text-base-content/70 mt-1 text-sm">
            Add reasons from an idle reminder or a Journal interval to see
            patterns here.
          </p>
        </div>
      ) : (
        <ol className="divide-base-300 divide-y">
          {summary.map((item) => (
            <li
              key={item.reasonCode}
              className="flex flex-wrap items-center justify-between gap-3 py-3 first:pt-0 last:pb-0"
            >
              <span className="text-base-content font-medium">
                {item.label}
              </span>
              <span className="text-base-content/70 text-sm">
                {item.occurrenceCount}{" "}
                {item.occurrenceCount === 1 ? "interval" : "intervals"}
                {" · "}
                {formatElapsedTime(item.durationSeconds)} associated
              </span>
            </li>
          ))}
        </ol>
      )}
    </section>
  );
};

export default DistractionSummary;
