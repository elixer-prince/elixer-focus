import BackgroundTrack from "@/features/countdown-timer/components/TimerDisplay/FocusRing/BackgroundTrack";
import ColouredArc from "@/features/countdown-timer/components/TimerDisplay/FocusRing/ColouredArc";
import EndDot from "@/features/countdown-timer/components/TimerDisplay/FocusRing/EndDot";
import {
  useTimerPaused,
  useTimerRunning,
  useStopwatchState,
} from "@/features/countdown-timer/stores/countdown-store";
import { useTimerMode } from "@/features/countdown-timer/stores/session-store";

const svgClass =
  "focus-ring pointer-events-none block size-full rotate-270 overflow-visible rounded-full";

const FocusRing = () => {
  const timerRunning = useTimerRunning();
  const timerPaused = useTimerPaused();
  const timerMode = useTimerMode();
  const stopwatchState = useStopwatchState();
  const isStopwatch = timerMode === "stopwatch";
  const isPulsing = isStopwatch
    ? stopwatchState.status === "running"
    : timerRunning && !timerPaused;

  const glowClassName =
    "focus-ring-glow pointer-events-none absolute inset-0 text-primary" +
    (isPulsing ? " focus-ring-pulse" : "");
  const glowStyle = isPulsing
    ? {}
    : {
        filter: isStopwatch
          ? "drop-shadow(0 0 0.4rem currentColor)"
          : "drop-shadow(0 0 0.25rem currentColor)",
      };

  if (isStopwatch) {
    return (
      <div className={glowClassName} style={glowStyle}>
        <svg className={svgClass} viewBox="0 0 344 344">
          <BackgroundTrack isActive />
        </svg>
      </div>
    );
  }

  return (
    <>
      <div className="pointer-events-none absolute inset-0">
        <svg className={svgClass} viewBox="0 0 344 344">
          <BackgroundTrack />
        </svg>
      </div>
      <div className={glowClassName} style={glowStyle}>
        <svg className={svgClass} viewBox="0 0 344 344">
          <ColouredArc />
          <EndDot />
        </svg>
      </div>
    </>
  );
};

export default FocusRing;
