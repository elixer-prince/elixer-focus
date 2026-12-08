import { useEffect, useState } from "react";
import { useActiveTimerSnapshot } from "@/features/countdown-timer/stores/countdown-store";
import { formatTimerEndTime } from "@/features/countdown-timer/utils/format-timer-end-time";
import { useTimeFormat } from "@/stores/date";

const CountdownEndTime = () => {
  const activeTimerSnapshot = useActiveTimerSnapshot();
  const timeFormat = useTimeFormat();
  const [now, setNow] = useState(() => Date.now());
  const isPaused = activeTimerSnapshot?.status === "paused";

  useEffect(() => {
    if (!isPaused) return;

    let timeoutId: number;
    const updateTime = () => {
      setNow(Date.now());
      timeoutId = window.setTimeout(updateTime, 60_000 - (Date.now() % 60_000));
    };

    updateTime();

    return () => window.clearTimeout(timeoutId);
  }, [isPaused]);

  const endsAt =
    activeTimerSnapshot?.status === "running"
      ? activeTimerSnapshot.endsAt
      : activeTimerSnapshot?.status === "paused" &&
          activeTimerSnapshot.pausedRemainingSeconds !== null
        ? new Date(
            now + activeTimerSnapshot.pausedRemainingSeconds * 1000,
          ).toISOString()
        : null;

  if (!endsAt) return null;

  const label = formatTimerEndTime(endsAt, timeFormat);
  if (!label) return null;

  return (
    <p className="text-base-content text-center text-sm">
      <time dateTime={endsAt}>{label}</time>
    </p>
  );
};

export default CountdownEndTime;
