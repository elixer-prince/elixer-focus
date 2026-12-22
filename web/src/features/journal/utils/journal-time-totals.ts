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
  const maximumDaySeconds = Math.min(
    24 * 60 * 60,
    Math.floor((to - from) / 1_000),
  );
  const totalFocusSeconds = Math.min(
    maximumDaySeconds,
    focusSeconds + trackedTotals.overrunBySessionType.Focus,
  );
  const totalBreakSeconds = Math.min(
    maximumDaySeconds - totalFocusSeconds,
    breakSessionSeconds +
      trackedTotals.overrunBySessionType["Short Break"] +
      trackedTotals.overrunBySessionType["Long Break"],
  );
  const availableIdleSeconds = Math.max(
    0,
    maximumDaySeconds - totalFocusSeconds - totalBreakSeconds,
  );

  return {
    focusSeconds: totalFocusSeconds,
    breakSeconds: totalBreakSeconds,
    idleSeconds: Math.min(trackedTotals.idleSeconds, availableIdleSeconds),
  };
};
