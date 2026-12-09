import useHandleCountdownState from "@/features/countdown-timer/hooks/useHandleCountdownState";
import {
  useRemainingTimeInSeconds,
  useStopwatchState,
} from "@/features/countdown-timer/stores/countdown-store";
import { useTimerMode } from "@/features/countdown-timer/stores/session-store";
import { getStopwatchElapsedMilliseconds } from "@/features/countdown-timer/utils/stopwatch";
import { formatTimeInMinutesAndSeconds } from "@/utils/formatting";
import { useEffect, useState } from "react";

const CountdownMinutesAndSeconds = () => {
  const remainingTimeInSeconds = useRemainingTimeInSeconds();
  const stopwatchState = useStopwatchState();
  const timerMode = useTimerMode();
  const isStopwatch = timerMode === "stopwatch";
  const [now, setNow] = useState(() => Date.now());
  const { isEndingSoon } = useHandleCountdownState();

  useEffect(() => {
    if (!isStopwatch) return;
    setNow(Date.now());
    if (stopwatchState.status !== "running") return;

    const intervalId = window.setInterval(() => setNow(Date.now()), 1_000);
    return () => window.clearInterval(intervalId);
  }, [isStopwatch, stopwatchState.status, stopwatchState.segmentStartedAt]);

  const displayedSeconds = isStopwatch
    ? Math.floor(getStopwatchElapsedMilliseconds(stopwatchState, now) / 1_000)
    : remainingTimeInSeconds;
  const showEndingSoon = !isStopwatch && isEndingSoon;

  const baseClasses = "z-10  text-7xl transition-colors duration-500";

  return (
    <div
      role={isStopwatch ? "timer" : undefined}
      aria-label={isStopwatch ? "Stopwatch elapsed time" : undefined}
      className={`${
        showEndingSoon ? "text-error animate-pulse" : ""
      } pointer-events-none ${baseClasses}`.trim()}
    >
      {formatTimeInMinutesAndSeconds(displayedSeconds)}
    </div>
  );
};

export default CountdownMinutesAndSeconds;
