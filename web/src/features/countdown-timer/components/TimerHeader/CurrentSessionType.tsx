import { Badge } from "@/components/ui";
import {
  useCurrentSessionType,
  useTimerMode,
} from "@/features/countdown-timer/stores/session-store";

const CurrentSessionType = () => {
  const currentSessionType = useCurrentSessionType();
  const timerMode = useTimerMode();

  return (
    <div className="flex flex-col items-center gap-2">
      <h2 className="current-session-type text-center text-4xl font-bold">
        {currentSessionType} <span className={"max-sm:hidden"}>Session</span>
      </h2>
      <Badge
        color={timerMode === "adaptive" ? "warning" : "primary"}
        variant="outline"
      >
        {timerMode === "adaptive" ? "Adaptive" : "Pomodoro"} mode
      </Badge>
    </div>
  );
};

export default CurrentSessionType;
