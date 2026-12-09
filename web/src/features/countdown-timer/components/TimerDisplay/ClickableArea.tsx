import useHandleCountdownState from "@/features/countdown-timer/hooks/useHandleCountdownState";
import { useStopwatchState } from "@/features/countdown-timer/stores/countdown-store";
import { useLastCompletedSession } from "@/features/countdown-timer/stores/session-history-store";
import { useTimerMode } from "@/features/countdown-timer/stores/session-store";

const ClickableArea = () => {
  const { handleCountdownState } = useHandleCountdownState();
  const lastCompletedSession = useLastCompletedSession();
  const timerMode = useTimerMode();
  const stopwatchStatus = useStopwatchState().status;
  const isStopwatch = timerMode === "stopwatch";
  const label = isStopwatch
    ? {
        idle: "Start stopwatch",
        running: "Pause stopwatch",
        paused: "Resume stopwatch",
        stopped: "Stopwatch is stopped",
      }[stopwatchStatus]
    : "Start or pause timer";

  return (
    <button
      type="button"
      aria-label={label}
      disabled={
        isStopwatch
          ? stopwatchStatus === "stopped"
          : lastCompletedSession !== null
      }
      onClick={handleCountdownState}
      className="clickable-area hover:bg-base-200 active:bg-base-100 bg-transition-all peer absolute inset-5 cursor-pointer rounded-full duration-1000 hover:duration-1000 active:duration-100"
    />
  );
};

export default ClickableArea;
