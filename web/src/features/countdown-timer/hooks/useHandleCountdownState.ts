import usePauseCountdown from "@/features/countdown-timer/hooks/usePauseCountdown";
import useStartCountdown from "@/features/countdown-timer/hooks/useStartCountdown";
import useStopwatchCommand from "@/features/countdown-timer/hooks/useStopwatchCommand";
import {
  useRemainingTimeInSeconds,
  useStopwatchState,
  useTimerPaused,
} from "@/features/countdown-timer/stores/countdown-store";
import { useTimerMode } from "@/features/countdown-timer/stores/session-store";

const useHandleCountdownState = () => {
  const { startCountdownWithSound } = useStartCountdown();
  const { pauseCountdown } = usePauseCountdown();
  const dispatchStopwatchCommand = useStopwatchCommand();

  const timerPaused = useTimerPaused();
  const remainingTimeInSeconds = useRemainingTimeInSeconds();
  const timerMode = useTimerMode();
  const stopwatchStatus = useStopwatchState().status;

  const isEndingSoon = remainingTimeInSeconds <= 10;

  const handleCountdownState = () => {
    if (timerMode === "stopwatch") {
      if (stopwatchStatus === "idle")
        return dispatchStopwatchCommand({ type: "stopwatch-start" });
      if (stopwatchStatus === "running")
        return dispatchStopwatchCommand({ type: "stopwatch-pause" });
      if (stopwatchStatus === "paused")
        return dispatchStopwatchCommand({ type: "stopwatch-resume" });
      return;
    }

    if (timerPaused) return startCountdownWithSound();
    pauseCountdown();
  };

  return { handleCountdownState, isEndingSoon };
};

export default useHandleCountdownState;
