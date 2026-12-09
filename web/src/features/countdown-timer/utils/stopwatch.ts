import type { StopwatchState } from "@/features/countdown-timer/stores/countdown-store";

export const getStopwatchElapsedMilliseconds = (
  stopwatchState: StopwatchState,
  now = Date.now(),
) => {
  if (stopwatchState.status !== "running" || !stopwatchState.segmentStartedAt) {
    return stopwatchState.elapsedMilliseconds;
  }

  const segmentStartedAt = Date.parse(stopwatchState.segmentStartedAt);
  if (!Number.isFinite(segmentStartedAt))
    return stopwatchState.elapsedMilliseconds;

  return (
    stopwatchState.elapsedMilliseconds + Math.max(0, now - segmentStartedAt)
  );
};
