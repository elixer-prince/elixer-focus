import type { CompletedSession } from "@/features/countdown-timer/types/completed-session";
import type { TrackedTimeTotals } from "@/features/countdown-timer/utils/tracked-intervals";

export type JournalTimeTotals = {
  focusSeconds: number;
  breakSeconds: number;
  idleSeconds: number;
};

export const getJournalTimeTotalsForRange = (
  sessions: CompletedSession[],
  focusSeconds: number,
  trackedTotals: TrackedTimeTotals,
  from: number,
  to: number,
): JournalTimeTotals => {
  const breakSessionSeconds = sessions.reduce((total, session) => {
    if (
      session.sessionType === "Focus" ||
      session.completedAt < from ||
      session.completedAt >= to
    ) {
      return total;
    }

    return total + session.durationInSeconds;
  }, 0);
  const totalFocusSeconds =
    focusSeconds + trackedTotals.overrunBySessionType.Focus;
  const totalBreakSeconds =
    breakSessionSeconds +
    trackedTotals.overrunBySessionType["Short Break"] +
    trackedTotals.overrunBySessionType["Long Break"];
  const availableIdleSeconds = Math.max(
    0,
    Math.floor((to - from) / 1_000) - totalFocusSeconds - totalBreakSeconds,
  );

  return {
    focusSeconds: totalFocusSeconds,
    breakSeconds: totalBreakSeconds,
    idleSeconds: Math.min(trackedTotals.idleSeconds, availableIdleSeconds),
  };
};
