import type { CompletedSession } from "@/features/countdown-timer/types/completed-session";
import type { TrackedInterval } from "@/features/countdown-timer/types/tracked-interval";
import type { DistractionLog } from "@/features/countdown-timer/types/distraction-log";
import type { Task } from "@/features/tasks/types/task";
import { getTrackedIntervalElapsedSeconds } from "@/features/countdown-timer/utils/tracked-intervals";
import { getDistractionReasonLabel } from "@/features/countdown-timer/utils/distraction-logs";
import { formatElapsedTime } from "@/utils/formatting";
import {
  calculateFocusSessionStreak,
  calculateHighestStreak,
} from "@/utils/streak";

export const calculateCurrentStreak = calculateFocusSessionStreak;

export type ProfileStats = {
  totalFocusHours: number;
  completedTasks: number;
  currentStreak: number;
  highestStreak: number;
};

export type ProfileActivity = {
  id: string;
  kind: "session" | "task" | "idle";
  title: string;
  detail: string;
  completedAt: number;
};

export type ProfileBadge = {
  id: "first-session" | "first-task";
  title: string;
  description: string;
  unlocked: boolean;
};

export const calculateProfileStats = (
  sessions: CompletedSession[],
  tasks: Task[],
): ProfileStats => {
  const totalFocusSeconds = sessions
    .filter((session) => session.sessionType === "Focus")
    .reduce((total, session) => total + session.durationInSeconds, 0);

  return {
    totalFocusHours: totalFocusSeconds / 3600,
    completedTasks: tasks.filter((task) => task.isCompleted).length,
    currentStreak: calculateCurrentStreak(sessions),
    highestStreak: calculateHighestStreak(sessions),
  };
};

const formatSessionDuration = (durationInSeconds: number) => {
  const minutes = Math.round(durationInSeconds / 60);
  return `${minutes} ${minutes === 1 ? "minute" : "minutes"}`;
};

export const getRecentProfileActivity = (
  sessions: CompletedSession[],
  tasks: Task[],
  trackedIntervals: TrackedInterval[] = [],
  limit = 5,
  now = Date.now(),
  distractionLogs: DistractionLog[] = [],
): ProfileActivity[] => {
  const overrunSecondsBySession = new Map<string, number>();
  for (const interval of trackedIntervals) {
    if (interval.kind !== "overrun" || !interval.sessionId) continue;

    const elapsedSeconds = getTrackedIntervalElapsedSeconds(interval, now);
    overrunSecondsBySession.set(
      interval.sessionId,
      (overrunSecondsBySession.get(interval.sessionId) ?? 0) + elapsedSeconds,
    );
  }

  const sessionActivity = sessions.map((session) => ({
    id: `session-${session.id}`,
    kind: "session" as const,
    title: `${session.sessionType} session`,
    detail: formatSessionDuration(
      session.durationInSeconds +
        (overrunSecondsBySession.get(session.id) ?? 0),
    ),
    completedAt: session.completedAt,
  }));

  const taskActivity = tasks
    .filter(
      (task): task is Task & { completedAt: number } =>
        task.isCompleted && typeof task.completedAt === "number",
    )
    .map((task) => ({
      id: `task-${task.id}`,
      kind: "task" as const,
      title: task.title,
      detail: "Task completed",
      completedAt: task.completedAt,
    }));

  const logsByInterval = new Map<string, DistractionLog[]>();
  for (const log of distractionLogs) {
    const intervalLogs = logsByInterval.get(log.intervalId) ?? [];
    intervalLogs.push(log);
    logsByInterval.set(log.intervalId, intervalLogs);
  }

  const idleActivity = trackedIntervals
    .filter((interval) => interval.kind === "idle")
    .map((interval) => {
      const labels = (logsByInterval.get(interval.id) ?? []).map((log) =>
        getDistractionReasonLabel(log.reasonCode),
      );
      const duration = formatElapsedTime(
        getTrackedIntervalElapsedSeconds(interval, now),
      );
      return {
        id: `idle-${interval.id}`,
        kind: "idle" as const,
        title: "Idle period",
        detail: [duration, ...labels].join(" · "),
        completedAt: interval.startedAt,
      };
    });

  return [...sessionActivity, ...taskActivity, ...idleActivity]
    .sort((first, second) => second.completedAt - first.completedAt)
    .slice(0, limit);
};

export const getProfileBadges = (
  sessions: CompletedSession[],
  tasks: Task[],
): ProfileBadge[] => [
  {
    id: "first-session",
    title: "First Session",
    description: "Complete your first session.",
    unlocked: sessions.length > 0,
  },
  {
    id: "first-task",
    title: "First Task",
    description: "Complete your first task.",
    unlocked: tasks.some((task) => task.isCompleted),
  },
];
