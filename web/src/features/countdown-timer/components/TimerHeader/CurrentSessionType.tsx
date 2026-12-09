import { Badge } from "@/components/ui";
import {
  useCurrentSessionType,
  useTimerMode,
} from "@/features/countdown-timer/stores/session-store";
import { getSessionTypeLabel } from "@/features/countdown-timer/utils/session-label";

const CurrentSessionType = () => {
  const currentSessionType = useCurrentSessionType();
  const timerMode = useTimerMode();

  return (
    <div className="flex flex-col items-center gap-2">
      <h2 className="current-session-type text-center text-4xl font-bold">
        {timerMode === "stopwatch" ? (
          "Stopwatch"
        ) : (
          <>
            {getSessionTypeLabel(currentSessionType, timerMode)}{" "}
            <span className={"max-sm:hidden"}>Session</span>
          </>
        )}
      </h2>
      {timerMode !== "stopwatch" && (
        <Badge
          color={timerMode === "adaptive" ? "warning" : "primary"}
          variant="outline"
        >
          {timerMode === "adaptive" ? "Adaptive" : "Pomodoro"} mode
        </Badge>
      )}
    </div>
  );
};

export default CurrentSessionType;
