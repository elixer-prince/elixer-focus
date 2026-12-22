import type { CompletedSession } from "@/features/countdown-timer/types/completed-session";
import type { Task } from "@/features/tasks/types/task";
import {
  calculateCurrentStreak,
  calculateProfileStats,
  getProfileBadges,
  getRecentProfileActivity,
} from "@/features/profile/utils/profile-data";

const createSession = (
  id: string,
  sessionType: CompletedSession["sessionType"],
  completedAt: number,
  durationInSeconds = 3600,
): CompletedSession => ({ id, sessionType, completedAt, durationInSeconds });

const createTask = (
  id: string,
  isCompleted = false,
  completedAt?: number,
): Task => ({
  id,
  title: `Task ${id}`,
  category: "uncategorised",
  isCompleted,
  isSelected: false,
  createdAt: 0,
  updatedAt: 0,
  completedAt,
});

const dayStart = (offsetFromToday: number) => {
  const date = new Date();
  date.setHours(0, 0, 0, 0);
  date.setDate(date.getDate() + offsetFromToday);
  return date.getTime();
};

describe("profile data", () => {
  it("AC-2, AC-8: calculates focus hours and completed tasks from store data", () => {
    const sessions = [
      createSession("focus-1", "Focus", dayStart(0), 3600),
      createSession("focus-2", "Focus", dayStart(0) + 1, 1800),
      createSession("break", "Short Break", dayStart(0) + 2, 900),
    ];
    const tasks = [
      createTask("done-1", true),
      createTask("open"),
      createTask("done-2", true),
    ];

    expect(calculateProfileStats(sessions, tasks)).toEqual({
      totalFocusHours: 1.5,
      completedTasks: 2,
      currentStreak: 1,
      highestStreak: 1,
    });
  });

  it("AC-2: counts consecutive local days ending today", () => {
    const sessions = [
      createSession("day-1", "Focus", dayStart(-1)),
      createSession("day-2", "Focus", dayStart(0)),
      createSession("break", "Short Break", dayStart(0) + 1),
    ];

    expect(calculateCurrentStreak(sessions)).toBe(2);
  });

  it("AC-2: resets to zero when the most recent focus day is older than yesterday", () => {
    const sessions = [
      createSession("day-2", "Focus", dayStart(-2)),
      createSession("day-3", "Focus", dayStart(-3)),
    ];

    expect(calculateCurrentStreak(sessions)).toBe(0);
  });

  it("AC-2: counts sessions on either side of local midnight separately", () => {
    const sessions = [
      createSession("before-midnight", "Focus", dayStart(-1) + 23 * 3600_000),
      createSession("after-midnight", "Focus", dayStart(0)),
    ];

    expect(calculateCurrentStreak(sessions)).toBe(2);
  });

  it("AC-2: returns a zero streak when there are no focus sessions", () => {
    expect(
      calculateCurrentStreak([
        createSession("break", "Long Break", dayStart(0)),
      ]),
    ).toBe(0);
    expect(calculateCurrentStreak([])).toBe(0);
  });

  it("AC-4: sorts mixed activity by completion time and keeps five entries", () => {
    const sessions = [
      createSession("session-1", "Focus", 100),
      createSession("session-2", "Focus", 200),
      createSession("session-3", "Focus", 300),
      createSession("session-4", "Focus", 400),
    ];
    const tasks = [
      createTask("task-1", true, 250),
      createTask("task-2", true, 350),
      createTask("task-3", true, 450),
      createTask("open", false, 500),
      createTask("missing-time", true),
    ];

    expect(getRecentProfileActivity(sessions, tasks)).toEqual([
      expect.objectContaining({ id: "task-task-3", completedAt: 450 }),
      expect.objectContaining({ id: "session-session-4", completedAt: 400 }),
      expect.objectContaining({ id: "task-task-2", completedAt: 350 }),
      expect.objectContaining({ id: "session-session-3", completedAt: 300 }),
      expect.objectContaining({ id: "task-task-1", completedAt: 250 }),
    ]);
  });

  it("includes idle activity by start time and exposes labels without notes", () => {
    const idleInterval = {
      id: "idle-1",
      kind: "idle" as const,
      startedAt: 100,
      endedAt: null,
      sessionId: null,
      userId: null,
      createdAt: 100,
      updatedAt: 100,
    };
    const logs = [
      {
        id: "reason-1",
        intervalId: idleInterval.id,
        reasonCode: "phone-social" as const,
        note: "Private note",
        userId: null,
        createdAt: 100,
        updatedAt: 100,
      },
    ];

    expect(
      getRecentProfileActivity([], [], [idleInterval], 5, 120_100, logs),
    ).toEqual([
      {
        id: "idle-idle-1",
        kind: "idle",
        title: "Idle period",
        detail: "2 minutes · Phone or social",
        completedAt: 100,
      },
    ]);
  });

  it("AC-5: unlocks starter badges when the related activity exists", () => {
    const sessions = [createSession("break", "Short Break", 1)];
    const tasks = [createTask("done", true)];

    expect(
      getProfileBadges([], [createTask("open")]).map((badge) => badge.unlocked),
    ).toEqual([false, false]);
    expect(
      getProfileBadges(sessions, tasks).map((badge) => badge.unlocked),
    ).toEqual([true, true]);
  });
});
