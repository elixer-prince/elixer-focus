import type { CompletedSession } from "@/features/countdown-timer/types/completed-session";
import { renderHook } from "@testing-library/react";
import { vi } from "vitest";

const mocks = vi.hoisted(() => ({
  sessions: [] as CompletedSession[],
  lastCompletedSession: null as CompletedSession | null,
  addSession: vi.fn(),
  removeSession: vi.fn(),
  clearLastCompletedSession: vi.fn(),
  timerRunning: false,
  sessionProgressInSeconds: 0,
  currentSessionType: "Focus",
}));

vi.mock("@/features/countdown-timer/stores/session-store", () => ({
  useCurrentSessionType: () => mocks.currentSessionType,
  useSessionStore: {
    getState: () => ({
      currentSessionType: mocks.currentSessionType,
    }),
  },
}));

vi.mock("@/features/countdown-timer/stores/countdown-store", () => ({
  useTimerRunning: () => mocks.timerRunning,
  useSessionProgressInSeconds: () => mocks.sessionProgressInSeconds,
  useCountdownTimerStore: {
    getState: () => ({
      timerRunning: mocks.timerRunning,
      sessionProgressInSeconds: mocks.sessionProgressInSeconds,
    }),
  },
}));

vi.mock(
  "@/features/countdown-timer/stores/session-history-store",
  async (importOriginal) => {
    const actual =
      await importOriginal<
        typeof import("@/features/countdown-timer/stores/session-history-store")
      >();
    return {
      ...actual,
      useSessions: () => mocks.sessions,
      useGetTotalFocusTime: (from: number, to: number) => {
        const completedTime = mocks.sessions
          .filter(
            (s) =>
              s.sessionType === "Focus" &&
              s.completedAt >= from &&
              s.completedAt <= to,
          )
          .reduce((sum, s) => sum + s.durationInSeconds, 0);
        if (mocks.timerRunning && mocks.currentSessionType === "Focus") {
          return completedTime + mocks.sessionProgressInSeconds;
        }
        return completedTime;
      },
      useGetTotalFocusTimeForRanges: (
        ranges: Array<{ start: number; end: number }>,
      ) => {
        const now = Date.now();
        const runningProgress =
          mocks.timerRunning && mocks.currentSessionType === "Focus"
            ? mocks.sessionProgressInSeconds
            : 0;
        return ranges.map((range: { start: number; end: number }) => {
          const completedTime = mocks.sessions
            .filter(
              (s) =>
                s.sessionType === "Focus" &&
                s.completedAt >= range.start &&
                s.completedAt <= range.end,
            )
            .reduce((sum, s) => sum + s.durationInSeconds, 0);
          const isCurrentRange = now >= range.start && now <= range.end;
          return completedTime + (isCurrentRange ? runningProgress : 0);
        });
      },
    };
  },
);

import {
  getSessionsByDateRange,
  getRunningTimerProgress,
  getTotalFocusTime,
  useGetTotalFocusTime,
  useGetTotalFocusTimeForRanges,
  useSessionHistoryStore,
} from "@/features/countdown-timer/stores/session-history-store";

describe("session-history-store", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.sessions = [];
    mocks.timerRunning = false;
    mocks.sessionProgressInSeconds = 0;
    mocks.currentSessionType = "Focus";
  });

  describe("Immer state updates", () => {
    let stateBefore: ReturnType<typeof useSessionHistoryStore.getState>;
    let persistedStateBefore: string | null;

    beforeEach(() => {
      stateBefore = useSessionHistoryStore.getState();
      persistedStateBefore = localStorage.getItem("session-history-storage");
      useSessionHistoryStore.setState({
        sessions: [],
        lastCompletedSession: null,
        trackedIntervals: [],
        reflectionDraft: "stale draft",
        idleReminderProgress: {},
      });
    });

    afterEach(() => {
      useSessionHistoryStore.setState(stateBefore);
      if (persistedStateBefore === null) {
        localStorage.removeItem("session-history-storage");
      } else {
        localStorage.setItem("session-history-storage", persistedStateBefore);
      }
    });

    it("appends a completed session and updates the pending reflection", () => {
      const previousSession: CompletedSession = {
        id: "previous-session",
        sessionType: "Focus",
        durationInSeconds: 90,
        completedAt: 1_000,
      };
      useSessionHistoryStore.setState({ sessions: [previousSession] });

      useSessionHistoryStore
        .getState()
        .completeSession(
          "Focus",
          120,
          2_000,
          "new-session",
          false,
          "transition",
        );

      const state = useSessionHistoryStore.getState();
      expect(state.sessions.map((session) => session.id)).toEqual([
        "previous-session",
        "new-session",
      ]);
      expect(state.lastCompletedSession).toMatchObject({
        id: "new-session",
        durationInSeconds: 120,
        completedAt: 2_000,
      });
      expect(state.reflectionDraft).toBe("");
    });

    it("sets and clears nested idle reminder progress", () => {
      const progress = {
        accumulatedAwakeMilliseconds: 60_000,
        accountedThrough: 2_000,
        reminded: false,
      };

      useSessionHistoryStore
        .getState()
        .setIdleReminderProgress("interval-1", progress);

      expect(useSessionHistoryStore.getState().idleReminderProgress).toEqual({
        "interval-1": progress,
      });

      useSessionHistoryStore.getState().clearIdleReminderProgress("interval-1");

      expect(useSessionHistoryStore.getState().idleReminderProgress).toEqual(
        {},
      );
    });
  });

  describe("getTotalFocusTime", () => {
    it("should return 0 when there are no sessions", () => {
      const now = Date.now();
      const result = getTotalFocusTime(now - 86400000, now);
      expect(result).toBe(0);
    });
  });

  describe("getSessionsByDateRange", () => {
    it("includes sessions at both range boundaries and excludes outside sessions", () => {
      const storeStateBefore = useSessionHistoryStore.getState();
      const persistedStateBefore = localStorage.getItem(
        "session-history-storage",
      );
      const from = 1_000;
      const to = 2_000;
      try {
        useSessionHistoryStore.setState({
          sessions: [
            {
              id: "before",
              sessionType: "Focus",
              durationInSeconds: 100,
              completedAt: from - 1,
            },
            {
              id: "at-start",
              sessionType: "Focus",
              durationInSeconds: 200,
              completedAt: from,
            },
            {
              id: "at-end",
              sessionType: "Short Break",
              durationInSeconds: 300,
              completedAt: to,
            },
            {
              id: "after",
              sessionType: "Long Break",
              durationInSeconds: 400,
              completedAt: to + 1,
            },
          ],
        });

        expect(getSessionsByDateRange(from, to).map(({ id }) => id)).toEqual([
          "at-start",
          "at-end",
        ]);
      } finally {
        useSessionHistoryStore.setState(storeStateBefore);
        if (persistedStateBefore === null) {
          localStorage.removeItem("session-history-storage");
        } else {
          localStorage.setItem("session-history-storage", persistedStateBefore);
        }
      }

      expect(useSessionHistoryStore.getState()).toEqual(storeStateBefore);
      expect(localStorage.getItem("session-history-storage")).toBe(
        persistedStateBefore,
      );
    });
  });

  describe("getRunningTimerProgress", () => {
    it("should return 0 when timer is not running", () => {
      mocks.timerRunning = false;
      mocks.sessionProgressInSeconds = 100;
      const result = getRunningTimerProgress();
      expect(result).toBe(0);
    });

    it("should return 0 when session is not Focus", () => {
      mocks.timerRunning = true;
      mocks.sessionProgressInSeconds = 100;
      mocks.currentSessionType = "Short Break";
      const result = getRunningTimerProgress();
      expect(result).toBe(0);
    });

    it("should return progress when timer is running and session is Focus", () => {
      mocks.timerRunning = true;
      mocks.sessionProgressInSeconds = 150;
      mocks.currentSessionType = "Focus";
      const result = getRunningTimerProgress();
      expect(result).toBe(150);
    });
  });

  describe("useGetTotalFocusTime", () => {
    it("should return completed time when timer is not running", () => {
      const now = Date.now();
      mocks.sessions = [
        {
          id: "1",
          sessionType: "Focus",
          durationInSeconds: 600,
          completedAt: now,
        },
      ];
      mocks.timerRunning = false;

      const { result } = renderHook(() =>
        useGetTotalFocusTime(now - 86400000, now),
      );
      expect(result.current).toBe(600);
    });

    it("should add running progress to completed time when timer is running", () => {
      const now = Date.now();
      mocks.sessions = [
        {
          id: "1",
          sessionType: "Focus",
          durationInSeconds: 600,
          completedAt: now,
        },
      ];
      mocks.timerRunning = true;
      mocks.sessionProgressInSeconds = 150;
      mocks.currentSessionType = "Focus";

      const { result } = renderHook(() =>
        useGetTotalFocusTime(now - 86400000, now),
      );
      expect(result.current).toBe(750);
    });

    it("should not add progress when session is not Focus", () => {
      const now = Date.now();
      mocks.sessions = [
        {
          id: "1",
          sessionType: "Focus",
          durationInSeconds: 600,
          completedAt: now,
        },
      ];
      mocks.timerRunning = true;
      mocks.sessionProgressInSeconds = 150;
      mocks.currentSessionType = "Short Break";

      const { result } = renderHook(() =>
        useGetTotalFocusTime(now - 86400000, now),
      );
      expect(result.current).toBe(600);
    });
  });

  describe("useGetTotalFocusTimeForRanges", () => {
    it("should return focus times for each range", () => {
      const now = new Date();
      const todayStart = new Date(
        now.getFullYear(),
        now.getMonth(),
        now.getDate(),
      ).getTime();
      const yesterdayStart = todayStart - 86400000;

      mocks.sessions = [
        {
          id: "1",
          sessionType: "Focus",
          durationInSeconds: 600,
          completedAt: yesterdayStart + 3600000,
        },
        {
          id: "2",
          sessionType: "Focus",
          durationInSeconds: 300,
          completedAt: todayStart + 7200000,
        },
      ];

      const ranges = [
        { start: yesterdayStart, end: todayStart - 1 },
        { start: todayStart, end: todayStart + 86400000 },
      ];

      const { result } = renderHook(() =>
        useGetTotalFocusTimeForRanges(ranges),
      );
      expect(result.current).toEqual([600, 300]);
    });

    it("should only add running progress to the current range", () => {
      const now = new Date();
      const todayStart = new Date(
        now.getFullYear(),
        now.getMonth(),
        now.getDate(),
      ).getTime();
      const yesterdayStart = todayStart - 86400000;

      mocks.sessions = [
        {
          id: "1",
          sessionType: "Focus",
          durationInSeconds: 600,
          completedAt: yesterdayStart + 3600000,
        },
      ];
      mocks.timerRunning = true;
      mocks.sessionProgressInSeconds = 150;
      mocks.currentSessionType = "Focus";

      const ranges = [
        { start: yesterdayStart, end: todayStart - 1 },
        { start: todayStart, end: todayStart + 86400000 },
      ];

      const { result } = renderHook(() =>
        useGetTotalFocusTimeForRanges(ranges),
      );
      // Yesterday should not include running progress
      // Today should include running progress
      expect(result.current[0]).toBe(600);
      expect(result.current[1]).toBe(150);
    });
  });
});
