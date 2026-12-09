import type { CountdownSession } from "@/features/countdown-timer/types/session";
import type { TimerMode } from "@elixer-focus/shared/timer";

export const getSessionTypeLabel = (
  sessionType: CountdownSession,
  timerMode: TimerMode,
): string => {
  if (timerMode === "adaptive" && sessionType === "Short Break")
    return "Derived Break";
  return sessionType;
};
