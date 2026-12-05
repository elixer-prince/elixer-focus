import { MdStop } from "react-icons/md";
import { dispatchTimerCommand } from "@/features/countdown-timer/services/timer-coordinator";
import {
  useTimerPaused,
  useTimerRunId,
  useTimerRunning,
} from "@/features/countdown-timer/stores/countdown-store";
import {
  useCurrentSessionType,
  useTimerMode,
} from "@/features/countdown-timer/stores/session-store";

const EndFocusButton = () => {
  const timerRunning = useTimerRunning();
  const timerPaused = useTimerPaused();
  const timerRunId = useTimerRunId();
  const timerMode = useTimerMode();
  const currentSessionType = useCurrentSessionType();

  if (
    timerMode !== "adaptive" ||
    currentSessionType !== "Focus" ||
    timerRunId === null
  )
    return null;

  return (
    <button
      className={"btn btn-soft btn-error"}
      onClick={() => dispatchTimerCommand({ type: "end-focus" })}
      disabled={!timerRunning && !timerPaused}
    >
      <MdStop size={24} />
      End focus
    </button>
  );
};

export default EndFocusButton;
