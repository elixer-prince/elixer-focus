import type { CountdownSession } from "@/features/countdown-timer/types/session";

export const getSessionTypeLabel = (
  sessionType: CountdownSession,
  timerMode: "pomodoro" | "adaptive",
): string => {
  if (timerMode === "adaptive" && sessionType === "Short Break")
    return "Derived Break";
  return sessionType;
};
