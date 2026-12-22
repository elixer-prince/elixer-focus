import { useSessionHistoryStore } from "@/features/countdown-timer/stores/session-history-store";
import {
  createStableTimerTransitionId,
  createTrackedIntervalId,
} from "@/features/countdown-timer/utils/timer-identities";

const resetTrackingStore = () => {
  useSessionHistoryStore.setState({
    sessions: [],
    lastCompletedSession: null,
    trackedIntervals: [],
    reflectionDraft: "",
    idleReminderProgress: {},
    distractionLogs: [],
  });
};

describe("session history tracking", () => {
  beforeEach(() => {
    localStorage.removeItem("session-history-storage");
    resetTrackingStore();
  });

  it("records a completed session and one linked overrun idempotently", () => {
    const store = useSessionHistoryStore.getState();
    store.startIdleInterval(1_000);

    store.completeSession("Focus", 1_500, 5_000, "run-1", true);
    store.completeSession("Focus", 1_500, 5_000, "run-1", true);

    const state = useSessionHistoryStore.getState();
    expect(state.sessions).toHaveLength(1);
    expect(state.sessions[0]).toEqual({
      id: "run-1",
      sessionType: "Focus",
      durationInSeconds: 1_500,
      completedAt: 5_000,
      createdAt: 5_000,
      updatedAt: 5_000,
    });
    expect(state.lastCompletedSession?.id).toBe("run-1");
    expect(state.trackedIntervals).toHaveLength(2);
    expect(state.trackedIntervals[0]).toMatchObject({
      kind: "idle",
      startedAt: 1_000,
      endedAt: 5_000,
      sessionId: null,
    });
    expect(state.trackedIntervals[1]).toMatchObject({
      kind: "overrun",
      startedAt: 5_000,
      endedAt: null,
      sessionId: "run-1",
    });
    expect(state.trackedIntervals[1]?.id).toBe(
      createTrackedIntervalId(
        createStableTimerTransitionId("run:run-1:completion"),
        "overrun",
      ),
    );
  });

  it("resolves an overrun into idle without closing the reflection twice", () => {
    const store = useSessionHistoryStore.getState();
    store.completeSession("Short Break", 300, 5_000, "run-2", true);

    store.resolvePendingSession("run-2", 8_000);
    store.resolvePendingSession("run-2", 9_000);

    const state = useSessionHistoryStore.getState();
    expect(state.lastCompletedSession).toBeNull();
    expect(state.trackedIntervals).toHaveLength(2);
    expect(state.trackedIntervals[0]).toMatchObject({
      kind: "overrun",
      startedAt: 5_000,
      endedAt: 8_000,
      sessionId: "run-2",
    });
    expect(state.trackedIntervals[1]).toMatchObject({
      kind: "idle",
      startedAt: 8_000,
      endedAt: null,
      sessionId: null,
    });
    expect(state.trackedIntervals[1]?.id).toBe(
      createTrackedIntervalId(
        createStableTimerTransitionId("session:run-2:reflection-resolved"),
        "idle",
      ),
    );
  });

  it("recreates a missing interval for an existing completed run with its stable ID", () => {
    const store = useSessionHistoryStore.getState();
    const transitionId = createStableTimerTransitionId("run:run-5:completion");
    const intervalId = createTrackedIntervalId(transitionId, "overrun");

    store.completeSession("Focus", 1_500, 5_000, "run-5", true, transitionId);
    useSessionHistoryStore.setState((state) => ({
      trackedIntervals: state.trackedIntervals.filter(
        (interval) => interval.id !== intervalId,
      ),
    }));
    store.completeSession("Focus", 1_500, 5_000, "run-5", true, transitionId);

    const state = useSessionHistoryStore.getState();
    expect(state.sessions).toHaveLength(1);
    expect(state.trackedIntervals).toHaveLength(1);
    expect(state.trackedIntervals[0]?.id).toBe(intervalId);
  });

  it("keeps post completion time idle when overrun attribution is disabled", () => {
    const store = useSessionHistoryStore.getState();
    store.completeSession("Long Break", 900, 5_000, "run-3", false);

    store.resolvePendingSession("run-3", 8_000);

    const state = useSessionHistoryStore.getState();
    expect(state.trackedIntervals).toHaveLength(1);
    expect(state.trackedIntervals[0]).toMatchObject({
      kind: "idle",
      startedAt: 5_000,
      endedAt: null,
      sessionId: null,
    });
  });

  it("removes a session overrun without removing idle history", () => {
    const store = useSessionHistoryStore.getState();
    store.startIdleInterval(1_000);
    store.completeSession("Focus", 1_500, 5_000, "run-4", true);

    useSessionHistoryStore.getState().removeSession("run-4");

    const state = useSessionHistoryStore.getState();
    expect(state.sessions).toHaveLength(0);
    expect(state.trackedIntervals).toHaveLength(2);
    expect(
      state.trackedIntervals.every((interval) => interval.kind === "idle"),
    ).toBe(true);
    expect(state.trackedIntervals[0]).toMatchObject({
      kind: "idle",
      startedAt: 1_000,
      endedAt: 5_000,
    });
    expect(state.trackedIntervals[1]).toMatchObject({
      kind: "idle",
      endedAt: null,
      sessionId: null,
    });
  });

  it("persists reminder progress separately and removes it when idle closes", () => {
    const store = useSessionHistoryStore.getState();
    store.startIdleInterval(1_000);
    const interval = useSessionHistoryStore
      .getState()
      .trackedIntervals.find((item) => item.endedAt === null)!;
    const trackedIntervals = useSessionHistoryStore.getState().trackedIntervals;
    const progress = {
      accumulatedAwakeMilliseconds: 60_000,
      accountedThrough: 61_000,
      reminded: false,
      acknowledged: false,
      notificationAttempted: false,
    };

    store.setIdleReminderProgress(interval.id, progress);

    expect(useSessionHistoryStore.getState().trackedIntervals).toEqual(
      trackedIntervals,
    );
    expect(
      useSessionHistoryStore.getState().idleReminderProgress[interval.id],
    ).toEqual(progress);
    expect(
      JSON.parse(localStorage.getItem("session-history-storage") ?? "{}").state
        .idleReminderProgress[interval.id],
    ).toEqual(progress);

    useSessionHistoryStore.getState().closeIdleInterval(70_000);

    expect(
      useSessionHistoryStore.getState().idleReminderProgress[interval.id],
    ).toBeUndefined();
  });

  it("migrates existing tracked intervals without changing their history", async () => {
    const interval = {
      id: "legacy-idle",
      kind: "idle",
      startedAt: 1_000,
      endedAt: null,
      sessionId: null,
      userId: null,
      createdAt: 1_000,
      updatedAt: 1_000,
    };
    localStorage.setItem(
      "session-history-storage",
      JSON.stringify({
        state: {
          sessions: [],
          lastCompletedSession: null,
          trackedIntervals: [interval],
          reflectionDraft: "",
        },
        version: 3,
      }),
    );

    await useSessionHistoryStore.persist.rehydrate();

    expect(useSessionHistoryStore.getState().trackedIntervals).toEqual([
      interval,
    ]);
    expect(useSessionHistoryStore.getState().idleReminderProgress).toEqual({});
  });

  it("migrates version 4 without rewriting intervals or reminder progress", async () => {
    const stateBefore = useSessionHistoryStore.getState();
    const persistedBefore = localStorage.getItem("session-history-storage");
    const session = {
      id: "legacy-session",
      sessionType: "Focus" as const,
      durationInSeconds: 1_500,
      completedAt: 2_000,
      createdAt: 2_000,
      updatedAt: 2_000,
    };
    const interval = {
      id: "legacy-interval",
      kind: "idle" as const,
      startedAt: 3_000,
      endedAt: null,
      sessionId: null,
      userId: null,
      createdAt: 3_000,
      updatedAt: 3_000,
    };
    const oldProgress = {
      accumulatedAwakeMilliseconds: 120_000,
      accountedThrough: 123_000,
      reminded: true,
    };

    try {
      localStorage.setItem(
        "session-history-storage",
        JSON.stringify({
          state: {
            sessions: [session],
            lastCompletedSession: session,
            trackedIntervals: [interval],
            reflectionDraft: "Keep this reflection",
            idleReminderProgress: { [interval.id]: oldProgress },
          },
          version: 4,
        }),
      );

      await useSessionHistoryStore.persist.rehydrate();

      const state = useSessionHistoryStore.getState();
      expect(state.sessions).toEqual([session]);
      expect(state.lastCompletedSession).toEqual(session);
      expect(state.trackedIntervals).toEqual([interval]);
      expect(state.reflectionDraft).toBe("Keep this reflection");
      expect(state.distractionLogs).toEqual([]);
      expect(state.idleReminderProgress[interval.id]).toEqual({
        ...oldProgress,
        acknowledged: false,
        notificationAttempted: false,
      });
    } finally {
      useSessionHistoryStore.setState(stateBefore);
      if (persistedBefore === null) {
        localStorage.removeItem("session-history-storage");
      } else {
        localStorage.setItem("session-history-storage", persistedBefore);
      }
    }
  });
});
