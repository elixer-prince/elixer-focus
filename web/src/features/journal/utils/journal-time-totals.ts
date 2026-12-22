import type { CompletedSession } from "@/features/countdown-timer/types/completed-session";
import type { TrackedTimeTotals } from "@/features/countdown-timer/utils/tracked-intervals";

export type JournalTimeTotals = {
  focusSeconds: number;
  breakSeconds: number;
  idleSeconds: number;
  capped: boolean;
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
  const maximumDaySeconds = Math.min(
    24 * 60 * 60,
    Math.floor((to - from) / 1_000),
  );
  const calculatedFocusSeconds =
    focusSeconds + trackedTotals.overrunBySessionType.Focus;
  const calculatedBreakSeconds =
    breakSessionSeconds +
    trackedTotals.overrunBySessionType["Short Break"] +
    trackedTotals.overrunBySessionType["Long Break"];
  const totalFocusSeconds = Math.min(maximumDaySeconds, calculatedFocusSeconds);
  const totalBreakSeconds = Math.min(
    maximumDaySeconds - totalFocusSeconds,
    calculatedBreakSeconds,
  );
  const availableIdleSeconds = Math.max(
    0,
    maximumDaySeconds - totalFocusSeconds - totalBreakSeconds,
  );
  const idleSeconds = Math.min(trackedTotals.idleSeconds, availableIdleSeconds);

  return {
    focusSeconds: totalFocusSeconds,
    breakSeconds: totalBreakSeconds,
    idleSeconds,
    capped:
      totalFocusSeconds < calculatedFocusSeconds ||
      totalBreakSeconds < calculatedBreakSeconds ||
      idleSeconds < trackedTotals.idleSeconds,
  };
};
