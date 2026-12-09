import PauseButton from "@/features/countdown-timer/components/ButtonControls/PauseButton";
import ResetButton from "@/features/countdown-timer/components/ButtonControls/ResetButton";
import SkipButton from "@/features/countdown-timer/components/ButtonControls/SkipButton";
import StartButton from "@/features/countdown-timer/components/ButtonControls/StartButton";
import EndFocusButton from "@/features/countdown-timer/components/ButtonControls/EndFocusButton";
import StopwatchControls from "@/features/countdown-timer/components/ButtonControls/StopwatchControls";
import {
  useTimerPaused,
  useTimerRunning,
} from "@/features/countdown-timer/stores/countdown-store";
import { useLastCompletedSession } from "@/features/countdown-timer/stores/session-history-store";
import { useTimerMode } from "@/features/countdown-timer/stores/session-store";

const ButtonControls = () => {
  const timerPaused = useTimerPaused();
  const timerRunning = useTimerRunning();
  const lastCompletedSession = useLastCompletedSession();
  const timerMode = useTimerMode();

  if (timerMode === "stopwatch") return <StopwatchControls />;

  return (
    <fieldset
      disabled={lastCompletedSession !== null}
      className="mb-8 flex justify-center gap-4"
    >
      <legend className="sr-only">Timer controls</legend>
      {timerPaused && <StartButton />}
      {!timerPaused && <PauseButton />}
      {timerRunning && <ResetButton />}
      <SkipButton />
      <EndFocusButton />
    </fieldset>
  );
};

export default ButtonControls;
