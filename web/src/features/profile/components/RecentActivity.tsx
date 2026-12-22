import { useSessions, useTaskHistory, useTasks } from "@/stores";
import {
  useDistractionLogs,
  useTrackedIntervals,
} from "@/features/countdown-timer/stores/session-history-store";
import { useEffect, useMemo, useState } from "react";
import { getRecentProfileActivity } from "@/features/profile/utils/profile-data";
import {
  MdCheckCircle,
  MdHistory,
  MdOutlineTimelapse,
  MdTimer,
} from "react-icons/md";

const RecentActivity = () => {
  const sessions = useSessions();
  const tasks = useTasks();
  const taskHistory = useTaskHistory();
  const trackedIntervals = useTrackedIntervals();
  const distractionLogs = useDistractionLogs();
  const [now, setNow] = useState(Date.now());
  const hasOpenTrackedInterval = trackedIntervals.some(
    (interval) =>
      (interval.kind === "overrun" || interval.kind === "idle") &&
      interval.endedAt === null,
  );

  useEffect(() => {
    if (!hasOpenTrackedInterval) return;

    const intervalId = setInterval(() => setNow(Date.now()), 1_000);
    return () => clearInterval(intervalId);
  }, [hasOpenTrackedInterval]);

  const activity = useMemo(
    () =>
      getRecentProfileActivity(
        sessions,
        [...tasks, ...taskHistory],
        trackedIntervals,
        5,
        now,
        distractionLogs,
      ),
    [sessions, tasks, taskHistory, trackedIntervals, now, distractionLogs],
  );

  return (
    <section
      aria-labelledby="recent-activity-heading"
      className="bg-base-100 rounded-box border-base-300 space-y-5 border p-6 shadow-sm transition-colors duration-500"
    >
      <header>
        <h2
          id="recent-activity-heading"
          className="text-base-content text-xl font-semibold"
        >
          Recent activity
        </h2>
        <p className="text-base-content/60 mt-1 text-sm">
          Your five latest sessions, tasks, and idle periods.
        </p>
      </header>

      {activity.length === 0 ? (
        <div className="border-base-300 rounded-box border border-dashed p-6 text-center">
          <MdHistory
            aria-hidden="true"
            className="text-base-content/40 mx-auto mb-2 size-7"
          />
          <h3 className="text-base-content font-medium">No activity yet</h3>
          <p className="text-base-content/60 mt-1 text-sm">
            Idle intervals, completed sessions, and finished tasks will appear
            here.
          </p>
        </div>
      ) : (
        <ol aria-label="Recent activity" className="divide-base-300 divide-y">
          {activity.map((item) => {
            const Icon =
              item.kind === "session"
                ? MdTimer
                : item.kind === "idle"
                  ? MdOutlineTimelapse
                  : MdCheckCircle;
            const completedAt = new Date(item.completedAt);

            return (
              <li
                key={item.id}
                className="flex items-start gap-4 py-4 first:pt-0 last:pb-0"
              >
                <span className="bg-primary/10 text-primary mt-1 grid size-10 shrink-0 place-items-center rounded-full">
                  <Icon aria-hidden="true" className="size-5" />
                </span>
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
                    <h3 className="text-base-content font-medium break-words">
                      {item.title}
                    </h3>
                    <time
                      className="text-base-content/50 text-sm"
                      dateTime={completedAt.toISOString()}
                    >
                      {completedAt.toLocaleString(undefined, {
                        dateStyle: "medium",
                        timeStyle: "short",
                      })}
                    </time>
                  </div>
                  <p className="text-base-content/60 mt-1 text-sm">
                    {item.detail}
                  </p>
                </div>
              </li>
            );
          })}
        </ol>
      )}
    </section>
  );
};

export default RecentActivity;
