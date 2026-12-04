import type { CompletedSession } from "@/features/countdown-timer/types/completed-session";

const getLocalDayStart = (timestamp: number) => {
  const date = new Date(timestamp);
  date.setHours(0, 0, 0, 0);
  return date.getTime();
};

export const calculateFocusSessionStreak = (sessions: CompletedSession[]) => {
  const focusDays = new Set<number>();

  for (const session of sessions) {
    if (session.sessionType === "Focus") {
      focusDays.add(getLocalDayStart(session.completedAt));
    }
  }

  if (focusDays.size === 0) return 0;

  const today = new Date();
  today.setHours(0, 0, 0, 0);

  const yesterday = new Date(today);
  yesterday.setDate(yesterday.getDate() - 1);

  let currentDay: Date;
  if (focusDays.has(today.getTime())) {
    currentDay = today;
  } else if (focusDays.has(yesterday.getTime())) {
    currentDay = yesterday;
  } else {
    return 0;
  }

  let streak = 0;
  while (focusDays.has(currentDay.getTime())) {
    streak++;
    currentDay.setDate(currentDay.getDate() - 1);
    currentDay.setHours(0, 0, 0, 0);
  }

  return streak;
};
