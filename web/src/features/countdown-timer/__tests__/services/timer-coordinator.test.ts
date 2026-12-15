import { waitFor } from "@testing-library/react";
import {
  dispatchTimerCommand,
  dispatchTimerCommandWithResult,
  getTimerCoordinatorStatus,
  restoreActiveTimerSnapshot,
  subscribeToIdleReminder,
  startTimerCoordinator,
} from "@/features/countdown-timer/services/timer-coordinator";
import {
  createIdleStopwatchState,
  useCountdownTimerStore,
} from "@/features/countdown-timer/stores/countdown-store";
import { useSessionHistoryStore } from "@/features/countdown-timer/stores/session-history-store";
import { useSessionStore } from "@/features/countdown-timer/stores/session-store";
import { useSleepScheduleStore } from "@/features/sleep-schedule/stores/sleep-schedule-store";
import type { ActiveTimerSnapshot } from "@/features/countdown-timer/types/active-timer";
import { useJournalStore } from "@/features/journal/stores/journal-store";
import {
  createStableTimerTransitionId,
  createTrackedIntervalId,
} from "@/features/countdown-timer/utils/timer-identities";
import { getFromLocalStorage, saveToLocalStorage } from "@/utils/storage";

const channels: FakeBroadcastChannel[] = [];

const makeActiveTimerSnapshot = (
  overrides: Partial<ActiveTimerSnapshot> = {},
): ActiveTimerSnapshot => ({
  status: "running",
  currentSessionType: "Focus",
  currentSessionCount: 2,
  sessionDurationSeconds: 1_500,
  sessionProgressSeconds: 300,
  segmentStartedAt: "2026-12-06T00:00:00.000Z",
  endsAt: new Date(Date.now() + 60_000).toISOString(),
  pausedRemainingSeconds: null,
  timerRunId: "15151515-1515-4151-8151-151515151515",
  activeRunDurationSeconds: 1_500,
  adaptiveBreakOverrideSeconds: null,
  transitionId: "16161616-1616-4161-8161-161616161616",
  createdAt: "2026-12-06T00:00:00.000Z",
  updatedAt: "2026-12-06T00:00:00.000Z",
  ...overrides,
});

class FakeBroadcastChannel {
  name: string;
  onmessage: ((event: MessageEvent) => void) | null = null;
  messages: unknown[] = [];
  closed = false;

  constructor(name: string) {
    this.name = name;
    channels.push(this);
  }

  postMessage(message: unknown) {
    this.messages.push(message);
  }

  close() {
    this.closed = true;
  }
}

const setInitialStoreState = () => {
  useCountdownTimerStore.setState({
    timerRunning: false,
    timerPaused: true,
    remainingTimeInSeconds: 1_500,
    startTimeInMinutes: 25,
    sessionProgressInSeconds: 0,
    timerRunId: null,
    activeRunDurationInSeconds: null,
    adaptiveBreakOverride: null,
    activeTimerSnapshot: null,
    stopwatchState: createIdleStopwatchState(),
  });
  useSessionStore.setState({
    focusDuration: 25,
    shortBreakDuration: 5,
    longBreakDuration: 15,
    sessionCountLimit: 4,
    currentSessionType: "Focus",
    previousSessionType: null,
    currentSessionCount: 0,
    totalSessionsCompleted: 0,
    attributeSessionOverrun: true,
    timerMode: "pomodoro",
    adaptiveBreakRatio: 1 / 3,
    idleReminderDelay: 15,
  });
  useSessionHistoryStore.setState({
    sessions: [],
    lastCompletedSession: null,
    trackedIntervals: [],
    reflectionDraft: "",
    idleReminderProgress: {},
    distractionLogs: [],
  });
  useJournalStore.setState({ entries: [], notes: [] });
  useSleepScheduleStore.setState({
    settings: {
      wakeTime: null,
      targetSleepDurationMinutes: 480,
      bedTimeOverride: null,
    },
    actualRecords: [],
    recoveryEntries: [],
  });
};

describe("timer coordinator", () => {
  let stopCoordinator: (() => void) | undefined;
  let unsubscribeIdleReminder: (() => void) | undefined;

  const startSupportedCoordinator = async () => {
    vi.stubGlobal("BroadcastChannel", FakeBroadcastChannel);
    Object.defineProperty(navigator, "locks", {
      configurable: true,
      value: {
        request: (_name: string, callback: () => Promise<void>) => callback(),
      },
    });
    stopCoordinator = startTimerCoordinator();
    await waitFor(() => expect(getTimerCoordinatorStatus().ready).toBe(true));
  };

  const startFallbackCoordinator = () => {
    vi.stubGlobal("BroadcastChannel", undefined);
    Object.defineProperty(navigator, "locks", {
      configurable: true,
      value: undefined,
    });
    stopCoordinator = startTimerCoordinator();
  };

  const startIdleReminderInterval = (startedAt: number) => {
    useSessionHistoryStore
      .getState()
      .startIdleInterval(startedAt, `idle-reminder:${startedAt}`);
    return useSessionHistoryStore
      .getState()
      .trackedIntervals.find(
        (interval) => interval.kind === "idle" && interval.endedAt === null,
      )!.id;
  };

  const reportIdleReminderTime = (
    intervalId: string,
    tabId: string,
    fromAt: number,
    toAt: number,
    isHidden = false,
  ) =>
    dispatchTimerCommand({
      type: "report-idle-reminder-time",
      intervalId,
      tabId,
      fromAt,
      toAt,
      isHidden,
    });

  beforeEach(() => {
    localStorage.clear();
    channels.length = 0;
    setInitialStoreState();
  });

  afterEach(() => {
    unsubscribeIdleReminder?.();
    unsubscribeIdleReminder = undefined;
    stopCoordinator?.();
    stopCoordinator = undefined;
    vi.unstubAllGlobals();
  });

  it("starts idle tracking and warns when coordination APIs are unavailable", () => {
    vi.stubGlobal("BroadcastChannel", undefined);
    Object.defineProperty(navigator, "locks", {
      configurable: true,
      value: undefined,
    });

    stopCoordinator = startTimerCoordinator();

    expect(getTimerCoordinatorStatus()).toEqual({
      ready: true,
      supported: false,
      isCoordinator: true,
    });
    expect(useSessionHistoryStore.getState().trackedIntervals).toMatchObject([
      { kind: "idle", endedAt: null, userId: null },
    ]);
  });

  it("holds the Web Lock and applies timer commands in the owner tab", async () => {
    vi.stubGlobal("BroadcastChannel", FakeBroadcastChannel);
    Object.defineProperty(navigator, "locks", {
      configurable: true,
      value: {
        request: (_name: string, callback: () => Promise<void>) => callback(),
      },
    });

    stopCoordinator = startTimerCoordinator();

    await waitFor(() =>
      expect(getTimerCoordinatorStatus()).toEqual({
        ready: true,
        supported: true,
        isCoordinator: true,
      }),
    );
    expect(channels[0].messages).toContainEqual({ type: "request-state" });
    expect(channels[0].messages).toContainEqual(
      expect.objectContaining({ type: "state" }),
    );

    useCountdownTimerStore.setState({ remainingTimeInSeconds: 300 });
    dispatchTimerCommand({ type: "start" });

    await waitFor(() =>
      expect(useCountdownTimerStore.getState().timerRunning).toBe(true),
    );
    expect(useCountdownTimerStore.getState().timerRunId).toBeTruthy();
    expect(useCountdownTimerStore.getState().activeRunDurationInSeconds).toBe(
      1_500,
    );
    expect(getFromLocalStorage<number>("timerEndTime")).not.toBeNull();
    const runningSnapshot =
      useCountdownTimerStore.getState().activeTimerSnapshot;
    expect(runningSnapshot).toMatchObject({ status: "running" });
    expect(runningSnapshot?.endsAt).not.toBeNull();
    expect(runningSnapshot?.updatedAt).toBeTruthy();
    const runId = useCountdownTimerStore.getState().timerRunId;
    await waitFor(() => {
      const stateMessages = channels[0].messages.filter(
        (message) =>
          typeof message === "object" &&
          message !== null &&
          "type" in message &&
          message.type === "state",
      ) as Array<{ snapshot: { activeTimerSnapshot: unknown } }>;
      expect(stateMessages.at(-1)?.snapshot.activeTimerSnapshot).toEqual(
        runningSnapshot,
      );
    });

    useCountdownTimerStore.setState({
      remainingTimeInSeconds: 299,
      sessionProgressInSeconds: 1,
    });
    expect(useCountdownTimerStore.getState().activeTimerSnapshot).toEqual(
      runningSnapshot,
    );

    dispatchTimerCommand({ type: "pause" });
    await waitFor(() =>
      expect(useCountdownTimerStore.getState().timerPaused).toBe(true),
    );
    expect(useCountdownTimerStore.getState().timerRunId).toBe(runId);
    const pausedSnapshot =
      useCountdownTimerStore.getState().activeTimerSnapshot;
    expect(pausedSnapshot).toMatchObject({
      status: "paused",
      endsAt: null,
      pausedRemainingSeconds: 299,
      sessionProgressSeconds: 1,
    });
    expect(pausedSnapshot?.transitionId).not.toBe(
      runningSnapshot?.transitionId,
    );
    expect(
      useSessionHistoryStore
        .getState()
        .trackedIntervals.some(
          (interval) => interval.kind === "idle" && interval.endedAt === null,
        ),
    ).toBe(true);

    dispatchTimerCommand({ type: "start" });
    await waitFor(() =>
      expect(useCountdownTimerStore.getState().timerPaused).toBe(false),
    );
    expect(useCountdownTimerStore.getState().timerRunId).toBe(runId);
    expect(useCountdownTimerStore.getState().activeRunDurationInSeconds).toBe(
      1_500,
    );
    expect(useCountdownTimerStore.getState().activeTimerSnapshot).toMatchObject(
      {
        status: "running",
        pausedRemainingSeconds: null,
      },
    );
    expect(
      useCountdownTimerStore.getState().activeTimerSnapshot?.transitionId,
    ).not.toBe(pausedSnapshot?.transitionId);
  });

  it("assigns an ID and configured duration to a legacy active timer", () => {
    vi.stubGlobal("BroadcastChannel", undefined);
    Object.defineProperty(navigator, "locks", {
      configurable: true,
      value: undefined,
    });
    const deadline = Date.now() + 60_000;
    saveToLocalStorage("timerEndTime", deadline);

    stopCoordinator = startTimerCoordinator();

    const timer = useCountdownTimerStore.getState();
    expect(timer.timerRunId).toBeTruthy();
    expect(timer.activeRunDurationInSeconds).toBe(1_500);
    expect(timer.timerRunning).toBe(true);
    expect(timer.timerPaused).toBe(false);
    expect(useSessionHistoryStore.getState().trackedIntervals).toHaveLength(0);
  });

  it("restores running timers from the absolute end time, including overrun", async () => {
    const snapshot = makeActiveTimerSnapshot();

    await restoreActiveTimerSnapshot(snapshot);

    expect(useCountdownTimerStore.getState().activeTimerSnapshot).toEqual(
      snapshot,
    );
    expect(useCountdownTimerStore.getState().timerRunning).toBe(true);
    expect(useCountdownTimerStore.getState().timerPaused).toBe(false);
    expect(
      useCountdownTimerStore.getState().remainingTimeInSeconds,
    ).toBeGreaterThanOrEqual(59);
    expect(
      useCountdownTimerStore.getState().remainingTimeInSeconds,
    ).toBeLessThanOrEqual(60);
    expect(useSessionStore.getState()).toMatchObject({
      currentSessionType: "Focus",
      currentSessionCount: 2,
    });

    const expiredSnapshot = makeActiveTimerSnapshot({
      endsAt: "2026-12-05T23:59:00.000Z",
      transitionId: "17171717-1717-4171-8171-171717171717",
    });
    await restoreActiveTimerSnapshot(expiredSnapshot);

    expect(useCountdownTimerStore.getState().remainingTimeInSeconds).toBe(0);
    expect(useCountdownTimerStore.getState().timerRunning).toBe(true);
    expect(useCountdownTimerStore.getState().timerPaused).toBe(false);
    expect(useCountdownTimerStore.getState().activeTimerSnapshot).toEqual(
      expiredSnapshot,
    );
  });

  it("restores an exact paused remaining time", async () => {
    const snapshot = makeActiveTimerSnapshot({
      status: "paused",
      segmentStartedAt: null,
      endsAt: null,
      pausedRemainingSeconds: 143,
    });

    await restoreActiveTimerSnapshot(snapshot);

    expect(useCountdownTimerStore.getState()).toMatchObject({
      timerRunning: false,
      timerPaused: true,
      remainingTimeInSeconds: 143,
      timerRunId: snapshot.timerRunId,
      activeTimerSnapshot: snapshot,
    });
  });

  it("waits for the local tab to apply an acknowledged remote restore", async () => {
    vi.stubGlobal("BroadcastChannel", FakeBroadcastChannel);
    Object.defineProperty(navigator, "locks", {
      configurable: true,
      value: {
        request: () => new Promise<void>(() => undefined),
      },
    });
    stopCoordinator = startTimerCoordinator();
    const snapshot = makeActiveTimerSnapshot();
    const restorePromise = restoreActiveTimerSnapshot(snapshot);

    channels[0].onmessage?.({
      data: {
        type: "state",
        snapshot: {
          timerRunning: false,
          timerPaused: true,
          remainingTimeInSeconds: 1_500,
          sessionProgressInSeconds: 0,
          timerEndTime: null,
          timerPausedRemainingTime: null,
          adaptiveBreakOverride: null,
          currentSessionType: "Focus",
          currentSessionCount: 0,
          activeTimerSnapshot: null,
        },
      },
    } as MessageEvent);

    await waitFor(() =>
      expect(
        channels[0].messages.some(
          (message) =>
            typeof message === "object" &&
            message !== null &&
            "type" in message &&
            message.type === "command",
        ),
      ).toBe(true),
    );
    const command = channels[0].messages.find(
      (message) =>
        typeof message === "object" &&
        message !== null &&
        "type" in message &&
        message.type === "command",
    ) as { requestId: string };
    let resolved = false;
    void restorePromise.then(() => {
      resolved = true;
    });

    channels[0].onmessage?.({
      data: {
        type: "command-result",
        requestId: command.requestId,
      },
    } as MessageEvent);
    await Promise.resolve();
    expect(resolved).toBe(false);

    channels[0].onmessage?.({
      data: {
        type: "state",
        snapshot: {
          timerRunning: true,
          timerPaused: false,
          remainingTimeInSeconds: 60,
          sessionProgressInSeconds: 300,
          timerEndTime: Date.parse(snapshot.endsAt!),
          timerPausedRemainingTime: null,
          adaptiveBreakOverride: null,
          currentSessionType: snapshot.currentSessionType,
          currentSessionCount: snapshot.currentSessionCount,
          activeTimerSnapshot: snapshot,
        },
      },
    } as MessageEvent);

    await expect(restorePromise).resolves.toBeUndefined();
    expect(useCountdownTimerStore.getState().activeTimerSnapshot).toEqual(
      snapshot,
    );
  });

  it("records one completion and interval using the shared run transition", async () => {
    vi.stubGlobal("BroadcastChannel", FakeBroadcastChannel);
    Object.defineProperty(navigator, "locks", {
      configurable: true,
      value: {
        request: (_name: string, callback: () => Promise<void>) => callback(),
      },
    });
    stopCoordinator = startTimerCoordinator();
    await waitFor(() =>
      expect(getTimerCoordinatorStatus().isCoordinator).toBe(true),
    );

    const completedAt = Date.now();
    useSessionHistoryStore.getState().closeIdleInterval(completedAt - 1_000);
    const timer = useCountdownTimerStore.getState();
    timer.setTimerRun("run-complete", 1_500);
    timer.setTimerRunning(true);
    timer.setTimerPaused(false);
    const transitionId = createStableTimerTransitionId(
      "run:run-complete:completion",
    );
    saveToLocalStorage("timerEndTime", completedAt);

    dispatchTimerCommand({
      type: "timer-ended",
      endTime: completedAt,
      timerRunId: "run-complete",
      transitionId,
    });

    await waitFor(() =>
      expect(useSessionStore.getState().currentSessionType).toBe("Short Break"),
    );
    const history = useSessionHistoryStore.getState();
    expect(history.sessions).toHaveLength(1);
    expect(history.sessions[0]).toMatchObject({
      id: "run-complete",
      durationInSeconds: 1_500,
      completedAt,
    });
    expect(history.trackedIntervals).toHaveLength(2);
    expect(
      history.trackedIntervals.find(
        (interval) =>
          interval.id === createTrackedIntervalId(transitionId, "overrun"),
      ),
    ).toMatchObject({
      id: createTrackedIntervalId(transitionId, "overrun"),
      kind: "overrun",
      sessionId: "run-complete",
      startedAt: completedAt,
      endedAt: null,
    });
    expect(useCountdownTimerStore.getState().activeTimerSnapshot).toMatchObject(
      {
        status: "idle",
        transitionId,
        currentSessionType: "Short Break",
      },
    );

    dispatchTimerCommand({
      type: "timer-ended",
      endTime: completedAt,
      timerRunId: "run-complete",
      transitionId,
    });
    await waitFor(() =>
      expect(useSessionHistoryStore.getState().sessions).toHaveLength(1),
    );
    expect(useSessionHistoryStore.getState().trackedIntervals).toHaveLength(2);
  });

  it("routes commands through BroadcastChannel while waiting for the lock", () => {
    vi.stubGlobal("BroadcastChannel", FakeBroadcastChannel);
    Object.defineProperty(navigator, "locks", {
      configurable: true,
      value: {
        request: () => new Promise<void>(() => undefined),
      },
    });

    stopCoordinator = startTimerCoordinator();
    dispatchTimerCommand({ type: "pause" });

    expect(channels[0].messages).toContainEqual({
      type: "command",
      command: { type: "pause" },
    });
  });

  it("applies a state broadcast to a follower tab", async () => {
    vi.stubGlobal("BroadcastChannel", FakeBroadcastChannel);
    Object.defineProperty(navigator, "locks", {
      configurable: true,
      value: {
        request: () => new Promise<void>(() => undefined),
      },
    });
    useSessionStore.setState({ sessionCountLimit: 6 });
    const persistedSessionState = localStorage.getItem("session-storage");
    useSessionStore.setState({ sessionCountLimit: 2 });
    localStorage.setItem("session-storage", persistedSessionState ?? "");
    stopCoordinator = startTimerCoordinator();
    const timerEndTime = Date.now() + 42_000;

    channels[0].onmessage?.({
      data: {
        type: "state",
        snapshot: {
          timerRunning: true,
          timerPaused: false,
          remainingTimeInSeconds: 42,
          sessionProgressInSeconds: 3,
          timerEndTime,
          timerPausedRemainingTime: null,
          stopwatchState: {
            ...createIdleStopwatchState(),
            status: "paused",
            elapsedMilliseconds: 12_345,
          },
        },
      },
    } as MessageEvent);

    await waitFor(() =>
      expect(getTimerCoordinatorStatus()).toEqual({
        ready: true,
        supported: true,
        isCoordinator: false,
      }),
    );
    expect(useCountdownTimerStore.getState()).toMatchObject({
      timerRunning: true,
      timerPaused: false,
      remainingTimeInSeconds: 42,
      sessionProgressInSeconds: 3,
      stopwatchState: {
        ...createIdleStopwatchState(),
        status: "paused",
        elapsedMilliseconds: 12_345,
      },
    });
    expect(useSessionStore.getState().sessionCountLimit).toBe(6);
    expect(getFromLocalStorage<number>("timerEndTime")).toBe(timerEndTime);
  });

  it("applies the adaptive break override from a state broadcast", async () => {
    vi.stubGlobal("BroadcastChannel", FakeBroadcastChannel);
    Object.defineProperty(navigator, "locks", {
      configurable: true,
      value: {
        request: () => new Promise<void>(() => undefined),
      },
    });
    stopCoordinator = startTimerCoordinator();

    channels[0].onmessage?.({
      data: {
        type: "state",
        snapshot: {
          timerRunning: false,
          timerPaused: true,
          remainingTimeInSeconds: 200,
          sessionProgressInSeconds: 0,
          timerEndTime: null,
          timerPausedRemainingTime: null,
          adaptiveBreakOverride: 200 / 60,
        },
      },
    } as MessageEvent);

    await waitFor(() =>
      expect(getTimerCoordinatorStatus().isCoordinator).toBe(false),
    );
    expect(useCountdownTimerStore.getState().adaptiveBreakOverride).toBeCloseTo(
      200 / 60,
    );
  });

  it("treats a state broadcast without an adaptive break override as none", async () => {
    vi.stubGlobal("BroadcastChannel", FakeBroadcastChannel);
    Object.defineProperty(navigator, "locks", {
      configurable: true,
      value: {
        request: () => new Promise<void>(() => undefined),
      },
    });
    useCountdownTimerStore.setState({ adaptiveBreakOverride: 200 / 60 });
    stopCoordinator = startTimerCoordinator();

    channels[0].onmessage?.({
      data: {
        type: "state",
        snapshot: {
          timerRunning: false,
          timerPaused: true,
          remainingTimeInSeconds: 200,
          sessionProgressInSeconds: 0,
          timerEndTime: null,
          timerPausedRemainingTime: null,
        },
      },
    } as MessageEvent);

    await waitFor(() =>
      expect(getTimerCoordinatorStatus().isCoordinator).toBe(false),
    );
    expect(useCountdownTimerStore.getState().adaptiveBreakOverride).toBeNull();
  });

  it("broadcasts the adaptive break override in state messages", async () => {
    vi.stubGlobal("BroadcastChannel", FakeBroadcastChannel);
    Object.defineProperty(navigator, "locks", {
      configurable: true,
      value: {
        request: (_name: string, callback: () => Promise<void>) => callback(),
      },
    });
    stopCoordinator = startTimerCoordinator();
    await waitFor(() => expect(getTimerCoordinatorStatus().ready).toBe(true));

    const stopwatchState = {
      ...createIdleStopwatchState(),
      status: "paused" as const,
      elapsedMilliseconds: 12_345,
    };
    useCountdownTimerStore.setState({
      adaptiveBreakOverride: 200 / 60,
      stopwatchState,
    });
    dispatchTimerCommand({ type: "set-timer-mode", mode: "adaptive" });

    await waitFor(() => {
      const states = channels[0].messages.filter(
        (message) => (message as { type?: string }).type === "state",
      );
      expect(states.at(-1)).toEqual(
        expect.objectContaining({
          snapshot: expect.objectContaining({
            adaptiveBreakOverride: 200 / 60,
            stopwatchState,
          }),
        }),
      );
    });
  });

  it("uses the last session count command processed by the coordinator", async () => {
    vi.stubGlobal("BroadcastChannel", FakeBroadcastChannel);
    Object.defineProperty(navigator, "locks", {
      configurable: true,
      value: {
        request: (_name: string, callback: () => Promise<void>) => callback(),
      },
    });
    stopCoordinator = startTimerCoordinator();
    await waitFor(() => expect(getTimerCoordinatorStatus().ready).toBe(true));

    channels[0].onmessage?.({
      data: {
        type: "command",
        command: { type: "set-session-count-limit", limit: 6 },
      },
    } as MessageEvent);
    channels[0].onmessage?.({
      data: {
        type: "command",
        command: { type: "set-session-count-limit", limit: 3 },
      },
    } as MessageEvent);

    await waitFor(() =>
      expect(useSessionStore.getState().sessionCountLimit).toBe(3),
    );
    expect(
      channels[0].messages.filter(
        (message) => (message as { type?: string }).type === "state",
      ),
    ).toHaveLength(3);
  });

  it("applies and persists idle reminder delay commands for other tabs", async () => {
    vi.stubGlobal("BroadcastChannel", FakeBroadcastChannel);
    Object.defineProperty(navigator, "locks", {
      configurable: true,
      value: {
        request: (_name: string, callback: () => Promise<void>) => callback(),
      },
    });
    stopCoordinator = startTimerCoordinator();
    await waitFor(() => expect(getTimerCoordinatorStatus().ready).toBe(true));

    channels[0].onmessage?.({
      data: {
        type: "command",
        command: { type: "set-idle-reminder-delay", delay: 25 },
      },
    } as MessageEvent);
    await waitFor(() =>
      expect(useSessionStore.getState().idleReminderDelay).toBe(25),
    );

    expect(
      JSON.parse(localStorage.getItem("session-storage") ?? "{}").state
        .idleReminderDelay,
    ).toBe(25);

    channels[0].onmessage?.({
      data: {
        type: "command",
        command: { type: "set-idle-reminder-delay", delay: 12 },
      },
    } as MessageEvent);
    await waitFor(() =>
      expect(
        channels[0].messages.filter(
          (message) => (message as { type?: string }).type === "state",
        ),
      ).toHaveLength(3),
    );

    expect(useSessionStore.getState().idleReminderDelay).toBe(25);
  });

  it("schedules a long break when a completed focus session reaches the limit", () => {
    vi.stubGlobal("BroadcastChannel", undefined);
    Object.defineProperty(navigator, "locks", {
      configurable: true,
      value: undefined,
    });
    useSessionStore.setState({ sessionCountLimit: 1, currentSessionCount: 0 });
    saveToLocalStorage("timerEndTime", Date.now() - 3_000);
    useCountdownTimerStore.setState({
      timerRunId: "completed-focus",
      activeRunDurationInSeconds: 1_500,
    });

    stopCoordinator = startTimerCoordinator();

    expect(useSessionStore.getState()).toMatchObject({
      currentSessionType: "Long Break",
      currentSessionCount: 0,
    });
    expect(useSessionHistoryStore.getState().sessions).toContainEqual(
      expect.objectContaining({
        id: "completed-focus",
        sessionType: "Focus",
      }),
    );
  });

  it("recovers an expired legacy timer as one session with its saved deadline", () => {
    vi.stubGlobal("BroadcastChannel", undefined);
    Object.defineProperty(navigator, "locks", {
      configurable: true,
      value: undefined,
    });
    const deadline = Date.now() - 3_000;
    saveToLocalStorage("timerEndTime", deadline);
    useCountdownTimerStore.setState({
      timerRunId: "legacy-run",
      activeRunDurationInSeconds: null,
    });

    stopCoordinator = startTimerCoordinator();

    const history = useSessionHistoryStore.getState();
    expect(history.sessions).toHaveLength(1);
    expect(history.sessions[0]).toMatchObject({
      id: "legacy-run",
      sessionType: "Focus",
      durationInSeconds: 1_500,
      completedAt: deadline,
    });
    expect(history.trackedIntervals).toContainEqual(
      expect.objectContaining({
        kind: "overrun",
        sessionId: "legacy-run",
        startedAt: deadline,
        endedAt: null,
      }),
    );
  });

  it("starts a missing pending reflection interval at its completion timestamp", () => {
    vi.stubGlobal("BroadcastChannel", undefined);
    Object.defineProperty(navigator, "locks", {
      configurable: true,
      value: undefined,
    });
    const session = {
      id: "pending-run",
      sessionType: "Short Break" as const,
      durationInSeconds: 300,
      completedAt: Date.now() - 10_000,
    };
    useSessionHistoryStore.setState({
      sessions: [session],
      lastCompletedSession: session,
      trackedIntervals: [],
      reflectionDraft: "Keep this draft",
    });

    stopCoordinator = startTimerCoordinator();

    expect(useSessionHistoryStore.getState().trackedIntervals).toContainEqual(
      expect.objectContaining({
        kind: "overrun",
        sessionId: session.id,
        startedAt: session.completedAt,
        endedAt: null,
      }),
    );
  });

  it("applies and persists a session count limit without interrupting the timer", async () => {
    vi.stubGlobal("BroadcastChannel", FakeBroadcastChannel);
    Object.defineProperty(navigator, "locks", {
      configurable: true,
      value: {
        request: (_name: string, callback: () => Promise<void>) => callback(),
      },
    });
    saveToLocalStorage("timerEndTime", Date.now() + 60_000);
    useCountdownTimerStore.setState({
      timerRunning: true,
      timerPaused: false,
      remainingTimeInSeconds: 60,
      sessionProgressInSeconds: 120,
      timerRunId: "active-run",
      activeRunDurationInSeconds: 1_500,
    });
    useSessionStore.setState({ currentSessionCount: 2 });

    stopCoordinator = startTimerCoordinator();
    await waitFor(() => expect(getTimerCoordinatorStatus().ready).toBe(true));
    const timerBeforeSave = useCountdownTimerStore.getState();

    dispatchTimerCommand({ type: "set-session-count-limit", limit: 6 });

    await waitFor(() =>
      expect(useSessionStore.getState().sessionCountLimit).toBe(6),
    );
    expect(useSessionStore.getState().currentSessionCount).toBe(2);
    expect(useCountdownTimerStore.getState()).toMatchObject({
      timerRunning: timerBeforeSave.timerRunning,
      timerPaused: timerBeforeSave.timerPaused,
      remainingTimeInSeconds: timerBeforeSave.remainingTimeInSeconds,
      sessionProgressInSeconds: timerBeforeSave.sessionProgressInSeconds,
      timerRunId: timerBeforeSave.timerRunId,
    });
    expect(channels[0].messages).toContainEqual(
      expect.objectContaining({ type: "state" }),
    );
    expect(
      JSON.parse(localStorage.getItem("session-storage") ?? "{}").state
        .sessionCountLimit,
    ).toBe(6);
  });

  it("schedules long breaks at the configured count and leaves manual switches unchanged", () => {
    vi.stubGlobal("BroadcastChannel", undefined);
    Object.defineProperty(navigator, "locks", {
      configurable: true,
      value: undefined,
    });
    useSessionStore.setState({ sessionCountLimit: 2, currentSessionCount: 0 });
    stopCoordinator = startTimerCoordinator();

    dispatchTimerCommand({
      type: "switch-session",
      sessionType: "Short Break",
    });
    expect(useSessionStore.getState().currentSessionCount).toBe(0);
    dispatchTimerCommand({ type: "switch-session", sessionType: "Focus" });
    expect(useSessionStore.getState().currentSessionCount).toBe(0);

    dispatchTimerCommand({ type: "skip" });
    expect(useSessionStore.getState()).toMatchObject({
      currentSessionType: "Short Break",
      currentSessionCount: 1,
    });
    dispatchTimerCommand({ type: "skip" });
    expect(useSessionStore.getState()).toMatchObject({
      currentSessionType: "Focus",
      currentSessionCount: 1,
    });
    dispatchTimerCommand({ type: "skip" });
    expect(useSessionStore.getState()).toMatchObject({
      currentSessionType: "Long Break",
      currentSessionCount: 0,
    });
    dispatchTimerCommand({ type: "skip" });
    expect(useSessionStore.getState()).toMatchObject({
      currentSessionType: "Focus",
      currentSessionCount: 0,
    });
  });

  it("defers a lowered limit until after the current short break and next focus session", () => {
    vi.stubGlobal("BroadcastChannel", undefined);
    Object.defineProperty(navigator, "locks", {
      configurable: true,
      value: undefined,
    });
    useSessionStore.setState({
      currentSessionType: "Short Break",
      currentSessionCount: 3,
      sessionCountLimit: 4,
    });
    stopCoordinator = startTimerCoordinator();

    dispatchTimerCommand({ type: "set-session-count-limit", limit: 2 });
    expect(useSessionStore.getState()).toMatchObject({
      currentSessionType: "Short Break",
      currentSessionCount: 3,
      sessionCountLimit: 2,
    });

    dispatchTimerCommand({ type: "skip" });
    expect(useSessionStore.getState()).toMatchObject({
      currentSessionType: "Focus",
      currentSessionCount: 3,
    });
    dispatchTimerCommand({ type: "skip" });
    expect(useSessionStore.getState()).toMatchObject({
      currentSessionType: "Long Break",
      currentSessionCount: 0,
    });
  });

  it("switches timer mode without interrupting the current session", () => {
    vi.stubGlobal("BroadcastChannel", undefined);
    Object.defineProperty(navigator, "locks", {
      configurable: true,
      value: undefined,
    });
    stopCoordinator = startTimerCoordinator();

    dispatchTimerCommand({ type: "set-timer-mode", mode: "adaptive" });
    expect(useSessionStore.getState().timerMode).toBe("adaptive");
    expect(useSessionStore.getState().currentSessionType).toBe("Focus");

    dispatchTimerCommand({ type: "set-timer-mode", mode: "pomodoro" });
    expect(useSessionStore.getState().timerMode).toBe("pomodoro");
  });

  it("persists the selected Stopwatch mode through the existing settings store", () => {
    vi.stubGlobal("BroadcastChannel", undefined);
    Object.defineProperty(navigator, "locks", {
      configurable: true,
      value: undefined,
    });
    stopCoordinator = startTimerCoordinator();

    dispatchTimerCommand({ type: "set-timer-mode", mode: "stopwatch" });

    const storedSession = JSON.parse(
      localStorage.getItem("session-storage") ?? "{}",
    );
    expect(storedSession.state.timerMode).toBe("stopwatch");
  });

  it("runs Stopwatch controls without creating session or idle history", () => {
    vi.stubGlobal("BroadcastChannel", undefined);
    Object.defineProperty(navigator, "locks", {
      configurable: true,
      value: undefined,
    });
    stopCoordinator = startTimerCoordinator();

    dispatchTimerCommand({ type: "set-timer-mode", mode: "stopwatch" });
    dispatchTimerCommand({ type: "stopwatch-start" });
    useCountdownTimerStore.setState((state) => ({
      stopwatchState: {
        ...state.stopwatchState,
        segmentStartedAt: new Date(Date.now() - 5_000).toISOString(),
      },
    }));
    dispatchTimerCommand({ type: "stopwatch-pause" });

    const pausedState = useCountdownTimerStore.getState().stopwatchState;
    expect(pausedState.status).toBe("paused");
    expect(pausedState.elapsedMilliseconds).toBeGreaterThanOrEqual(5_000);
    expect(pausedState.segmentStartedAt).toBeNull();
    expect(useSessionHistoryStore.getState().sessions).toEqual([]);
    expect(
      useSessionHistoryStore
        .getState()
        .trackedIntervals.every((interval) => interval.endedAt !== null),
    ).toBe(true);

    dispatchTimerCommand({ type: "stopwatch-resume" });
    useCountdownTimerStore.setState((state) => ({
      stopwatchState: {
        ...state.stopwatchState,
        segmentStartedAt: new Date(Date.now() - 2_000).toISOString(),
      },
    }));
    dispatchTimerCommand({ type: "stopwatch-stop" });

    const stoppedState = useCountdownTimerStore.getState().stopwatchState;
    expect(stoppedState.status).toBe("stopped");
    expect(stoppedState.elapsedMilliseconds).toBeGreaterThanOrEqual(7_000);
    expect(useSessionHistoryStore.getState().sessions).toEqual([]);
    expect(
      useSessionHistoryStore
        .getState()
        .trackedIntervals.find((interval) => interval.endedAt === null)?.kind,
    ).toBe("idle");

    const countdownRemaining =
      useCountdownTimerStore.getState().remainingTimeInSeconds;
    dispatchTimerCommand({ type: "stopwatch-start" });
    dispatchTimerCommand({ type: "stopwatch-reset" });

    expect(useCountdownTimerStore.getState().stopwatchState).toEqual({
      ...createIdleStopwatchState(),
      resumeCountdownOnReturn: false,
    });
    expect(useCountdownTimerStore.getState().remainingTimeInSeconds).toBe(
      countdownRemaining,
    );
    expect(useSessionHistoryStore.getState().sessions).toEqual([]);
  });

  it("preserves and resumes a running countdown when switching through Stopwatch", () => {
    vi.stubGlobal("BroadcastChannel", undefined);
    Object.defineProperty(navigator, "locks", {
      configurable: true,
      value: undefined,
    });
    useCountdownTimerStore.setState({
      timerRunning: true,
      timerPaused: false,
      remainingTimeInSeconds: 500,
      timerRunId: "countdown-run",
      activeRunDurationInSeconds: 1_500,
    });
    saveToLocalStorage("timerEndTime", Date.now() + 500_000);
    stopCoordinator = startTimerCoordinator();

    dispatchTimerCommand({ type: "set-timer-mode", mode: "stopwatch" });

    dispatchTimerCommand({ type: "stopwatch-start" });
    dispatchTimerCommand({ type: "stopwatch-reset" });
    expect(
      useCountdownTimerStore.getState().stopwatchState.resumeCountdownOnReturn,
    ).toBe(true);

    expect(useCountdownTimerStore.getState()).toMatchObject({
      timerRunning: true,
      timerPaused: true,
      remainingTimeInSeconds: 500,
      stopwatchState: { resumeCountdownOnReturn: true },
    });
    expect(useSessionHistoryStore.getState().trackedIntervals).toEqual([]);

    dispatchTimerCommand({ type: "set-timer-mode", mode: "adaptive" });

    expect(useCountdownTimerStore.getState()).toMatchObject({
      timerRunning: true,
      timerPaused: false,
      stopwatchState: { resumeCountdownOnReturn: false },
    });
    expect(useSessionStore.getState().timerMode).toBe("adaptive");
  });

  it("does not resume a manually paused countdown after switching through Stopwatch", () => {
    vi.stubGlobal("BroadcastChannel", undefined);
    Object.defineProperty(navigator, "locks", {
      configurable: true,
      value: undefined,
    });
    useCountdownTimerStore.setState({
      timerRunning: true,
      timerPaused: true,
      remainingTimeInSeconds: 400,
      timerRunId: "paused-countdown-run",
      activeRunDurationInSeconds: 1_500,
    });
    saveToLocalStorage("timerPausedRemainingTime", 400);
    stopCoordinator = startTimerCoordinator();

    dispatchTimerCommand({ type: "set-timer-mode", mode: "stopwatch" });

    expect(
      useCountdownTimerStore.getState().stopwatchState.resumeCountdownOnReturn,
    ).toBe(false);

    dispatchTimerCommand({ type: "set-timer-mode", mode: "pomodoro" });

    expect(useCountdownTimerStore.getState()).toMatchObject({
      timerRunning: true,
      timerPaused: true,
      remainingTimeInSeconds: 400,
    });
    expect(
      useSessionHistoryStore
        .getState()
        .trackedIntervals.find((interval) => interval.endedAt === null)?.kind,
    ).toBe("idle");
  });

  it("restores Stopwatch only when it was running before a mode switch", () => {
    vi.stubGlobal("BroadcastChannel", undefined);
    Object.defineProperty(navigator, "locks", {
      configurable: true,
      value: undefined,
    });
    stopCoordinator = startTimerCoordinator();

    dispatchTimerCommand({ type: "set-timer-mode", mode: "stopwatch" });
    dispatchTimerCommand({ type: "stopwatch-start" });
    useCountdownTimerStore.setState((state) => ({
      stopwatchState: {
        ...state.stopwatchState,
        segmentStartedAt: new Date(Date.now() - 3_000).toISOString(),
      },
    }));
    dispatchTimerCommand({ type: "set-timer-mode", mode: "adaptive" });

    expect(useCountdownTimerStore.getState().stopwatchState).toMatchObject({
      status: "paused",
      resumeOnModeReturn: true,
    });
    expect(
      useCountdownTimerStore.getState().stopwatchState.elapsedMilliseconds,
    ).toBeGreaterThanOrEqual(3_000);

    dispatchTimerCommand({ type: "set-timer-mode", mode: "stopwatch" });
    expect(useCountdownTimerStore.getState().stopwatchState).toMatchObject({
      status: "running",
      resumeOnModeReturn: false,
    });

    dispatchTimerCommand({ type: "stopwatch-pause" });
    dispatchTimerCommand({ type: "set-timer-mode", mode: "pomodoro" });
    expect(useCountdownTimerStore.getState().stopwatchState).toMatchObject({
      status: "paused",
      resumeOnModeReturn: false,
    });

    dispatchTimerCommand({ type: "set-timer-mode", mode: "stopwatch" });
    expect(useCountdownTimerStore.getState().stopwatchState.status).toBe(
      "paused",
    );
  });

  it("restores Stopwatch running intent after a mode switch and reload", () => {
    vi.stubGlobal("BroadcastChannel", undefined);
    Object.defineProperty(navigator, "locks", {
      configurable: true,
      value: undefined,
    });
    useSessionStore.setState({ timerMode: "stopwatch" });
    useCountdownTimerStore.setState({
      stopwatchState: {
        ...createIdleStopwatchState(),
        status: "running",
        elapsedMilliseconds: 3_000,
        segmentStartedAt: new Date(Date.now() - 2_000).toISOString(),
      },
    });
    stopCoordinator = startTimerCoordinator();

    expect(useCountdownTimerStore.getState().stopwatchState).toMatchObject({
      status: "running",
      elapsedMilliseconds: 3_000,
    });
    expect(useSessionHistoryStore.getState().sessions).toEqual([]);
    expect(useSessionHistoryStore.getState().trackedIntervals).toEqual([]);
  });

  it("ignores countdown completion after switching to Stopwatch", () => {
    vi.stubGlobal("BroadcastChannel", undefined);
    Object.defineProperty(navigator, "locks", {
      configurable: true,
      value: undefined,
    });
    useCountdownTimerStore.setState({
      timerRunning: true,
      timerPaused: false,
      timerRunId: "stale-countdown-run",
      activeRunDurationInSeconds: 1_500,
    });
    saveToLocalStorage("timerEndTime", Date.now() + 60_000);
    stopCoordinator = startTimerCoordinator();

    dispatchTimerCommand({ type: "set-timer-mode", mode: "stopwatch" });
    dispatchTimerCommand({
      type: "timer-ended",
      endTime: Date.now(),
      timerRunId: "stale-countdown-run",
      transitionId: "stale-countdown-completion",
    });

    expect(useSessionHistoryStore.getState().sessions).toEqual([]);
    expect(useSessionStore.getState().currentSessionType).toBe("Focus");
    expect(useCountdownTimerStore.getState().timerPaused).toBe(true);
  });

  it("sets the adaptive break ratio and ignores invalid values", () => {
    vi.stubGlobal("BroadcastChannel", undefined);
    Object.defineProperty(navigator, "locks", {
      configurable: true,
      value: undefined,
    });
    stopCoordinator = startTimerCoordinator();

    dispatchTimerCommand({ type: "set-adaptive-break-ratio", ratio: 0.25 });
    expect(useSessionStore.getState().adaptiveBreakRatio).toBe(0.25);

    dispatchTimerCommand({ type: "set-adaptive-break-ratio", ratio: 0.34 });
    expect(useSessionStore.getState().adaptiveBreakRatio).toBe(0.25);

    dispatchTimerCommand({ type: "set-adaptive-break-ratio", ratio: NaN });
    expect(useSessionStore.getState().adaptiveBreakRatio).toBe(0.25);
  });

  it("ends focus early in Adaptive mode and records actual focus time", () => {
    vi.stubGlobal("BroadcastChannel", undefined);
    Object.defineProperty(navigator, "locks", {
      configurable: true,
      value: undefined,
    });
    useSessionStore.setState({ timerMode: "adaptive" });
    useCountdownTimerStore.setState({
      sessionProgressInSeconds: 600,
      timerRunId: "active-run",
      activeRunDurationInSeconds: 1_500,
    });

    stopCoordinator = startTimerCoordinator();

    dispatchTimerCommand({ type: "end-focus" });

    const history = useSessionHistoryStore.getState();
    expect(history.sessions).toContainEqual(
      expect.objectContaining({
        id: "active-run",
        sessionType: "Focus",
        durationInSeconds: 600,
      }),
    );
    expect(history.lastCompletedSession?.id).toBe("active-run");
    // 10 minutes elapsed at one third = 3 minute 20 second break (200 seconds)
    expect(useCountdownTimerStore.getState().remainingTimeInSeconds).toBe(200);
    expect(useSessionStore.getState().currentSessionType).toBe("Short Break");
  });

  it("keeps the adaptive Short Break when an early end focus reflection resolves", () => {
    vi.stubGlobal("BroadcastChannel", undefined);
    Object.defineProperty(navigator, "locks", {
      configurable: true,
      value: undefined,
    });
    useSessionStore.setState({ timerMode: "adaptive" });
    useCountdownTimerStore.setState({
      sessionProgressInSeconds: 600,
      timerRunId: "active-run",
      activeRunDurationInSeconds: 1_500,
    });

    stopCoordinator = startTimerCoordinator();

    dispatchTimerCommand({ type: "end-focus" });
    expect(useSessionStore.getState().currentSessionType).toBe("Short Break");

    dispatchTimerCommand({
      type: "resolve-reflection",
      sessionId: "active-run",
      draft: "",
      save: false,
      mood: null,
      imageUrls: [],
      emoji: null,
    });

    expect(useSessionStore.getState().currentSessionType).toBe("Short Break");
    expect(useCountdownTimerStore.getState().remainingTimeInSeconds).toBe(200);
    expect(useSessionHistoryStore.getState().lastCompletedSession).toBeNull();
  });

  it("keeps the adaptive break override until the Short Break session ends", () => {
    vi.stubGlobal("BroadcastChannel", undefined);
    Object.defineProperty(navigator, "locks", {
      configurable: true,
      value: undefined,
    });
    useSessionStore.setState({ timerMode: "adaptive" });
    useCountdownTimerStore.setState({
      sessionProgressInSeconds: 600,
      timerRunId: "active-run",
      activeRunDurationInSeconds: 1_500,
    });

    stopCoordinator = startTimerCoordinator();

    dispatchTimerCommand({ type: "end-focus" });

    // 10 minutes at one third = 200 seconds = 3.33 minutes. The override must
    // survive the reset so idle sync, reloads, and other tabs keep the break.
    expect(useCountdownTimerStore.getState().adaptiveBreakOverride).toBeCloseTo(
      200 / 60,
    );

    dispatchTimerCommand({
      type: "resolve-reflection",
      sessionId: "active-run",
      draft: "",
      save: false,
      mood: null,
      imageUrls: [],
      emoji: null,
    });
    expect(useCountdownTimerStore.getState().adaptiveBreakOverride).toBeCloseTo(
      200 / 60,
    );

    dispatchTimerCommand({ type: "skip" });
    expect(useSessionStore.getState().currentSessionType).toBe("Focus");
    expect(useCountdownTimerStore.getState().adaptiveBreakOverride).toBeNull();
  });

  it("recovers an expired adaptive Focus session onto the proportional Short Break", () => {
    vi.stubGlobal("BroadcastChannel", undefined);
    Object.defineProperty(navigator, "locks", {
      configurable: true,
      value: undefined,
    });
    useSessionStore.setState({
      timerMode: "adaptive",
      focusDuration: 25,
      attributeSessionOverrun: true,
    });
    saveToLocalStorage("timerEndTime", Date.now() - 600_000);
    useCountdownTimerStore.setState({
      timerRunId: "expired-run",
      activeRunDurationInSeconds: 1_500,
    });

    stopCoordinator = startTimerCoordinator();

    // 25 minute max plus 10 minutes overrun = 35 minutes actual focus.
    // 35 minutes at one third = 11 minute 40 second break (700 seconds).
    expect(useSessionStore.getState().currentSessionType).toBe("Short Break");
    expect(useCountdownTimerStore.getState().remainingTimeInSeconds).toBe(700);
    expect(useSessionHistoryStore.getState().lastCompletedSession?.id).toBe(
      "expired-run",
    );

    dispatchTimerCommand({
      type: "resolve-reflection",
      sessionId: "expired-run",
      draft: "",
      save: false,
      mood: null,
      imageUrls: [],
      emoji: null,
    });

    expect(useSessionStore.getState().currentSessionType).toBe("Short Break");
    expect(useCountdownTimerStore.getState().remainingTimeInSeconds).toBe(700);
    expect(useSessionHistoryStore.getState().lastCompletedSession).toBeNull();
  });

  it("adaptive mode never schedules a Long Break", () => {
    vi.stubGlobal("BroadcastChannel", undefined);
    Object.defineProperty(navigator, "locks", {
      configurable: true,
      value: undefined,
    });
    useSessionStore.setState({
      timerMode: "adaptive",
      sessionCountLimit: 1,
      currentSessionCount: 0,
    });
    stopCoordinator = startTimerCoordinator();

    dispatchTimerCommand({ type: "skip" });
    expect(useSessionStore.getState().currentSessionType).toBe("Short Break");
    // Adaptive mode does not count toward a long break cycle
    expect(useSessionStore.getState().currentSessionCount).toBe(0);

    dispatchTimerCommand({ type: "skip" });
    expect(useSessionStore.getState().currentSessionType).toBe("Focus");

    dispatchTimerCommand({ type: "skip" });
    expect(useSessionStore.getState().currentSessionType).toBe("Short Break");
    expect(useSessionStore.getState().currentSessionType).not.toBe(
      "Long Break",
    );
  });

  it("moves an idle long break to focus when switching to adaptive mode", () => {
    vi.stubGlobal("BroadcastChannel", undefined);
    Object.defineProperty(navigator, "locks", {
      configurable: true,
      value: undefined,
    });
    useSessionStore.setState({
      timerMode: "pomodoro",
      currentSessionType: "Long Break",
    });
    useCountdownTimerStore.setState({
      startTimeInMinutes: 15,
      remainingTimeInSeconds: 900,
    });
    stopCoordinator = startTimerCoordinator();

    dispatchTimerCommand({ type: "set-timer-mode", mode: "adaptive" });

    expect(useSessionStore.getState().currentSessionType).toBe("Focus");
    expect(useCountdownTimerStore.getState().startTimeInMinutes).toBe(25);
    expect(useCountdownTimerStore.getState().remainingTimeInSeconds).toBe(1500);
  });

  it("clears a leftover long break when returning from stopwatch to adaptive", () => {
    vi.stubGlobal("BroadcastChannel", undefined);
    Object.defineProperty(navigator, "locks", {
      configurable: true,
      value: undefined,
    });
    useSessionStore.setState({
      timerMode: "stopwatch",
      currentSessionType: "Long Break",
    });
    stopCoordinator = startTimerCoordinator();

    dispatchTimerCommand({ type: "set-timer-mode", mode: "adaptive" });

    expect(useSessionStore.getState().currentSessionType).toBe("Focus");
  });

  it("keeps a running long break on mode switch and advances it to focus", () => {
    vi.stubGlobal("BroadcastChannel", undefined);
    Object.defineProperty(navigator, "locks", {
      configurable: true,
      value: undefined,
    });
    useSessionStore.setState({
      timerMode: "pomodoro",
      currentSessionType: "Long Break",
    });
    useCountdownTimerStore.setState({
      timerRunId: "long-break-run",
      activeRunDurationInSeconds: 900,
      timerRunning: true,
      timerPaused: false,
    });
    saveToLocalStorage("timerEndTime", Date.now() + 60_000);
    stopCoordinator = startTimerCoordinator();

    dispatchTimerCommand({ type: "set-timer-mode", mode: "adaptive" });
    expect(useSessionStore.getState().currentSessionType).toBe("Long Break");

    dispatchTimerCommand({ type: "skip" });
    expect(useSessionStore.getState().currentSessionType).toBe("Focus");
  });

  it("adaptive Focus overrun resolution sets a proportional Short Break from max plus overrun", () => {
    vi.stubGlobal("BroadcastChannel", undefined);
    Object.defineProperty(navigator, "locks", {
      configurable: true,
      value: undefined,
    });
    useSessionStore.setState({
      timerMode: "adaptive",
      focusDuration: 25,
      attributeSessionOverrun: true,
    });
    const now = Date.now();
    useSessionHistoryStore.setState({
      sessions: [
        {
          id: "run-1",
          sessionType: "Focus",
          durationInSeconds: 1_500,
          completedAt: now,
        },
      ],
      lastCompletedSession: {
        id: "run-1",
        sessionType: "Focus",
        durationInSeconds: 1_500,
        completedAt: now,
      },
      trackedIntervals: [
        {
          id: "iv-1",
          kind: "overrun",
          startedAt: now - 600_000,
          endedAt: null,
          sessionId: "run-1",
          userId: null,
          createdAt: now - 600_000,
          updatedAt: now - 600_000,
        },
      ],
      reflectionDraft: "",
    });

    // No coordinator started: dispatch falls through to applyCommand directly.
    dispatchTimerCommand({
      type: "resolve-reflection",
      sessionId: "run-1",
      draft: "",
      save: false,
      mood: null,
      imageUrls: [],
      emoji: null,
    });

    // 25 minute max plus 10 minutes overrun = 35 minutes actual focus.
    // 35 minutes at one third = 11 minute 40 second break (700 seconds).
    expect(useCountdownTimerStore.getState().remainingTimeInSeconds).toBe(700);
    expect(useSessionStore.getState().currentSessionType).toBe("Short Break");
    expect(useSessionHistoryStore.getState().lastCompletedSession).toBeNull();
  });

  it("counts awake time with no sleep plan and triggers once per idle interval", () => {
    const now = Date.now();
    useSessionStore.setState({ idleReminderDelay: 5 });
    const intervalId = startIdleReminderInterval(now - 5 * 60_000);
    startFallbackCoordinator();
    const listener = vi.fn();
    unsubscribeIdleReminder = subscribeToIdleReminder(listener);

    reportIdleReminderTime(intervalId, "visible-tab", now - 5 * 60_000, now);
    reportIdleReminderTime(intervalId, "visible-tab", now - 1_000, now);

    expect(
      useSessionHistoryStore.getState().idleReminderProgress[intervalId],
    ).toMatchObject({
      accumulatedAwakeMilliseconds: 5 * 60_000,
      reminded: true,
    });
    expect(listener).toHaveBeenCalledTimes(1);
    expect(listener).toHaveBeenCalledWith({
      intervalId,
      targetTabId: "visible-tab",
      attemptNotification: false,
    });
  });

  it("reminds during idle time after a session reflection is resolved", () => {
    const now = Date.now();
    const startedAt = now - 5 * 60_000 - 1_000;
    useSessionStore.setState({ idleReminderDelay: 5 });
    useSessionHistoryStore
      .getState()
      .completeSession("Focus", 1_500, startedAt, "resolved-session", false);
    useSessionHistoryStore
      .getState()
      .resolvePendingSession("resolved-session", startedAt + 1_000);
    const intervalId = useSessionHistoryStore
      .getState()
      .trackedIntervals.find(
        (interval) => interval.kind === "idle" && interval.endedAt === null,
      )!.id;
    startFallbackCoordinator();
    const listener = vi.fn();
    unsubscribeIdleReminder = subscribeToIdleReminder(listener);

    reportIdleReminderTime(intervalId, "visible-tab", startedAt, now);

    expect(listener).toHaveBeenCalledWith({
      intervalId,
      targetTabId: "visible-tab",
      attemptNotification: false,
    });
  });

  it("pauses progress during planned sleep and resumes after wake", () => {
    const sleepSettings = {
      wakeTime: "07:00",
      targetSleepDurationMinutes: 480,
      bedTimeOverride: null,
    };
    useSleepScheduleStore.setState({ settings: sleepSettings });
    useSessionStore.setState({ idleReminderDelay: 10 });
    const startedAt = new Date(2026, 10, 25, 22, 55).getTime();
    const bedAt = new Date(2026, 10, 25, 23, 10).getTime();
    const wokeAt = new Date(2026, 10, 26, 7, 5).getTime();
    const intervalId = startIdleReminderInterval(startedAt);
    startFallbackCoordinator();
    const listener = vi.fn();
    unsubscribeIdleReminder = subscribeToIdleReminder(listener);

    reportIdleReminderTime(intervalId, "visible-tab", startedAt, bedAt);

    expect(
      useSessionHistoryStore.getState().idleReminderProgress[intervalId],
    ).toMatchObject({
      accumulatedAwakeMilliseconds: 5 * 60_000,
      reminded: false,
    });
    expect(listener).not.toHaveBeenCalled();

    reportIdleReminderTime(intervalId, "visible-tab", bedAt, wokeAt);

    expect(
      useSessionHistoryStore.getState().idleReminderProgress[intervalId],
    ).toMatchObject({
      accumulatedAwakeMilliseconds: 10 * 60_000,
      reminded: true,
    });
    expect(listener).toHaveBeenCalledTimes(1);
  });

  it.each(["running countdown", "running stopwatch"])(
    "does not count time during a %s",
    (ineligibleState) => {
      const now = Date.now();
      const startedAt = now - 5 * 60_000;
      useSessionStore.setState({ idleReminderDelay: 5 });
      const intervalId = startIdleReminderInterval(startedAt);
      startFallbackCoordinator();

      if (ineligibleState === "running countdown") {
        useCountdownTimerStore.setState({
          timerRunning: true,
          timerPaused: false,
        });
      } else if (ineligibleState === "running stopwatch") {
        useCountdownTimerStore.setState({
          stopwatchState: {
            ...createIdleStopwatchState(),
            status: "running",
          },
        });
      }

      reportIdleReminderTime(intervalId, "visible-tab", startedAt, now);

      expect(
        useSessionHistoryStore.getState().idleReminderProgress[intervalId],
      ).toMatchObject({
        accumulatedAwakeMilliseconds: 0,
        reminded: false,
      });
    },
  );

  it("counts idle time while a session reflection is still pending", () => {
    const now = Date.now();
    const startedAt = now - 5 * 60_000;
    useSessionStore.setState({
      idleReminderDelay: 5,
      attributeSessionOverrun: false,
    });
    useSessionHistoryStore
      .getState()
      .completeSession("Focus", 1_500, startedAt, "pending-session", false);
    const intervalId = useSessionHistoryStore
      .getState()
      .trackedIntervals.find(
        (interval) => interval.kind === "idle" && interval.endedAt === null,
      )!.id;
    startFallbackCoordinator();
    const listener = vi.fn();
    unsubscribeIdleReminder = subscribeToIdleReminder(listener);

    reportIdleReminderTime(intervalId, "visible-tab", startedAt, now);

    expect(
      useSessionHistoryStore.getState().idleReminderProgress[intervalId],
    ).toMatchObject({
      accumulatedAwakeMilliseconds: 5 * 60_000,
      reminded: true,
    });
    expect(listener).toHaveBeenCalledTimes(1);
  });

  it("attempts one hidden notification after a visible reminder is due", () => {
    const now = Date.now();
    const startedAt = now - 5 * 60_000;
    useSessionStore.setState({ idleReminderDelay: 5 });
    const intervalId = startIdleReminderInterval(startedAt);
    startFallbackCoordinator();
    const listener = vi.fn();
    unsubscribeIdleReminder = subscribeToIdleReminder(listener);

    reportIdleReminderTime(intervalId, "visible-tab", startedAt, now);
    expect(
      useSessionHistoryStore.getState().idleReminderProgress[intervalId],
    ).toMatchObject({ reminded: true, notificationAttempted: false });
    expect(listener).toHaveBeenCalledWith({
      intervalId,
      targetTabId: "visible-tab",
      attemptNotification: false,
    });

    listener.mockClear();
    dispatchTimerCommand({
      type: "attempt-idle-reminder-notification",
      intervalId,
      tabId: "visible-tab",
    });
    dispatchTimerCommand({
      type: "attempt-idle-reminder-notification",
      intervalId,
      tabId: "visible-tab",
    });

    expect(
      useSessionHistoryStore.getState().idleReminderProgress[intervalId],
    ).toMatchObject({ reminded: true, notificationAttempted: true });
    expect(listener).toHaveBeenCalledTimes(1);
    expect(listener).toHaveBeenCalledWith({
      intervalId,
      targetTabId: "visible-tab",
      attemptNotification: true,
    });
  });

  it("saves reasons through the timer coordinator and rejects duplicate labels", async () => {
    const intervalId = startIdleReminderInterval(Date.now());
    startFallbackCoordinator();
    const reasons = [{ reasonCode: "phone-social" as const, note: "Check" }];

    await dispatchTimerCommandWithResult({
      type: "save-distraction-logs",
      intervalId,
      reasons,
    });

    expect(
      JSON.parse(localStorage.getItem("session-history-storage") ?? "{}").state
        .distractionLogs,
    ).toMatchObject([
      { intervalId, reasonCode: "phone-social", note: "Check" },
    ]);
    await expect(
      dispatchTimerCommandWithResult({
        type: "save-distraction-logs",
        intervalId,
        reasons,
      }),
    ).rejects.toThrow("This reason is already saved for the interval.");
    expect(useSessionHistoryStore.getState().distractionLogs).toHaveLength(1);
  });

  it("waits for owner command results in a follower tab", async () => {
    vi.stubGlobal("BroadcastChannel", FakeBroadcastChannel);
    Object.defineProperty(navigator, "locks", {
      configurable: true,
      value: { request: () => new Promise<void>(() => undefined) },
    });
    stopCoordinator = startTimerCoordinator();
    const channel = channels[0]!;
    const snapshot = {
      timerRunning: false,
      timerPaused: true,
      remainingTimeInSeconds: 1_500,
      sessionProgressInSeconds: 0,
      timerEndTime: null,
      timerPausedRemainingTime: null,
      adaptiveBreakOverride: null,
      currentSessionType: "Focus",
      currentSessionCount: 0,
      activeTimerSnapshot: null,
      stopwatchState: createIdleStopwatchState(),
    };
    channel.onmessage?.({
      data: { type: "state", snapshot },
    } as MessageEvent);
    await waitFor(() => expect(getTimerCoordinatorStatus().ready).toBe(true));

    const successfulCommand = dispatchTimerCommandWithResult({
      type: "dismiss-idle-reminder",
      intervalId: "idle-1",
    });
    await waitFor(() =>
      expect(channel.messages.at(-1)).toMatchObject({ type: "command" }),
    );
    const successRequestId = (
      channel.messages.at(-1) as { requestId: string }
    ).requestId;
    channel.onmessage?.({
      data: { type: "command-result", requestId: successRequestId },
    } as MessageEvent);
    await expect(successfulCommand).resolves.toBeUndefined();

    const failedCommand = dispatchTimerCommandWithResult({
      type: "save-distraction-logs",
      intervalId: "idle-1",
      reasons: [{ reasonCode: "phone-social" }],
    });
    await waitFor(() =>
      expect(channel.messages.at(-1)).toMatchObject({ type: "command" }),
    );
    const failureRequestId = (
      channel.messages.at(-1) as { requestId: string }
    ).requestId;
    channel.onmessage?.({
      data: {
        type: "command-result",
        requestId: failureRequestId,
        error: "Storage full",
      },
    } as MessageEvent);
    await expect(failedCommand).rejects.toThrow("Storage full");
  });

  it("persists a reason batch before broadcasting and rejects a duplicate tab write", async () => {
    const intervalId = startIdleReminderInterval(Date.now());
    await startSupportedCoordinator();
    const channel = channels[0]!;
    const observedPersistedLogs: unknown[][] = [];
    const originalPostMessage = channel.postMessage.bind(channel);
    channel.postMessage = (message) => {
      const type = (message as { type?: string }).type;
      if (type === "state" || type === "command-result") {
        const persistedState = JSON.parse(
          localStorage.getItem("session-history-storage") ?? "{}",
        ).state;
        if (persistedState.distractionLogs?.length) {
          observedPersistedLogs.push(persistedState.distractionLogs);
        }
      }
      originalPostMessage(message);
    };

    const command = {
      type: "save-distraction-logs" as const,
      intervalId,
      reasons: [{ reasonCode: "phone-social" as const, note: "Check" }],
    };
    const sendOwnerCommand = (requestId: string) => {
      channel.onmessage?.({
        data: { type: "command", command, requestId },
      } as MessageEvent);
    };

    sendOwnerCommand("reason-save-first");
    await waitFor(() =>
      expect(channel.messages).toContainEqual({
        type: "command-result",
        requestId: "reason-save-first",
      }),
    );

    expect(observedPersistedLogs.length).toBeGreaterThan(0);
    expect(useSessionHistoryStore.getState().distractionLogs).toHaveLength(1);

    sendOwnerCommand("reason-save-duplicate");
    await waitFor(() =>
      expect(channel.messages).toContainEqual({
        type: "command-result",
        requestId: "reason-save-duplicate",
        error: "This reason is already saved for the interval.",
      }),
    );
    expect(useSessionHistoryStore.getState().distractionLogs).toHaveLength(1);
  });

  it.each(["pomodoro", "adaptive", "stopwatch"] as const)(
    "starts Focus from idle without changing %s mode settings",
    async (mode) => {
      useSessionStore.setState({
        timerMode: mode,
        currentSessionType: "Short Break",
        focusDuration: 35,
        shortBreakDuration: 7,
        longBreakDuration: 18,
        sessionCountLimit: 6,
        adaptiveBreakRatio: 0.3,
      });
      if (mode === "stopwatch") {
        useCountdownTimerStore.setState({
          stopwatchState: {
            ...createIdleStopwatchState(),
            status: "stopped",
            elapsedMilliseconds: 45_000,
          },
        });
      }
      startFallbackCoordinator();
      const intervalId = startIdleReminderInterval(Date.now() - 120_000);

      await dispatchTimerCommandWithResult({ type: "start-focus-from-idle" });

      const session = useSessionStore.getState();
      const timer = useCountdownTimerStore.getState();
      expect(session).toMatchObject({
        timerMode: mode,
        currentSessionType: "Focus",
        focusDuration: 35,
        shortBreakDuration: 7,
        longBreakDuration: 18,
        sessionCountLimit: 6,
        adaptiveBreakRatio: 0.3,
      });
      expect(
        useSessionHistoryStore
          .getState()
          .trackedIntervals.find((interval) => interval.id === intervalId)
          ?.endedAt,
      ).not.toBeNull();
      expect(
        useSessionHistoryStore.getState().idleReminderProgress[intervalId],
      ).toBeUndefined();

      if (mode === "stopwatch") {
        expect(timer.stopwatchState).toMatchObject({
          status: "running",
          elapsedMilliseconds: 0,
        });
      } else {
        expect(timer).toMatchObject({
          timerRunning: true,
          timerPaused: false,
          startTimeInMinutes: 35,
          remainingTimeInSeconds: 35 * 60,
        });
      }
    },
  );

  it("counts time while a countdown timer is manually paused", () => {
    const now = Date.now();
    const startedAt = now - 5 * 60_000;
    useSessionStore.setState({ idleReminderDelay: 5 });
    const intervalId = startIdleReminderInterval(startedAt);
    startFallbackCoordinator();
    useCountdownTimerStore.setState({
      timerRunning: true,
      timerPaused: true,
    });
    const listener = vi.fn();
    unsubscribeIdleReminder = subscribeToIdleReminder(listener);

    reportIdleReminderTime(intervalId, "visible-tab", startedAt, now);

    expect(
      useSessionHistoryStore.getState().idleReminderProgress[intervalId],
    ).toMatchObject({
      accumulatedAwakeMilliseconds: 5 * 60_000,
      reminded: true,
    });
    expect(listener).toHaveBeenCalledTimes(1);
  });

  it("deduplicates overlapping visible reports from multiple tabs", async () => {
    const startedAt = Date.now() - 10 * 60_000;
    useSessionStore.setState({ idleReminderDelay: 10 });
    const intervalId = startIdleReminderInterval(startedAt);
    await startSupportedCoordinator();
    const listener = vi.fn();
    unsubscribeIdleReminder = subscribeToIdleReminder(listener);
    const stateMessageCount = channels[0].messages.filter(
      (message) => (message as { type?: string }).type === "state",
    ).length;
    const sendFromTab = (tabId: string, fromAt: number, toAt: number) =>
      channels[0].onmessage?.({
        data: {
          type: "command",
          command: {
            type: "report-idle-reminder-time",
            intervalId,
            tabId,
            fromAt,
            toAt,
            isHidden: false,
          },
        },
      } as MessageEvent);

    sendFromTab("first-tab", startedAt, startedAt + 5 * 60_000);
    await waitFor(() =>
      expect(
        useSessionHistoryStore.getState().idleReminderProgress[intervalId]
          ?.accumulatedAwakeMilliseconds,
      ).toBe(5 * 60_000),
    );
    sendFromTab("second-tab", startedAt + 2 * 60_000, startedAt + 7 * 60_000);
    await waitFor(() =>
      expect(
        useSessionHistoryStore.getState().idleReminderProgress[intervalId]
          ?.accumulatedAwakeMilliseconds,
      ).toBe(7 * 60_000),
    );
    expect(listener).not.toHaveBeenCalled();
    sendFromTab("second-tab", startedAt + 7 * 60_000, startedAt + 10 * 60_000);

    await waitFor(() => expect(listener).toHaveBeenCalledTimes(1));

    expect(listener).toHaveBeenCalledWith({
      intervalId,
      targetTabId: "second-tab",
      attemptNotification: false,
    });
    expect(
      channels[0].messages.filter(
        (message) => (message as { type?: string }).type === "state",
      ),
    ).toHaveLength(stateMessageCount + 1);
    expect(
      channels[0].messages.filter(
        (message) => (message as { type?: string }).type === "idle-reminder",
      ),
    ).toHaveLength(1);
  });

  it("restores progress after coordinator handoff and triggers only once", async () => {
    const startedAt = Date.now() - 10 * 60_000;
    useSessionStore.setState({ idleReminderDelay: 10 });
    const intervalId = startIdleReminderInterval(startedAt);
    await startSupportedCoordinator();
    reportIdleReminderTime(
      intervalId,
      "first-tab",
      startedAt,
      startedAt + 5 * 60_000,
    );
    await waitFor(() =>
      expect(
        useSessionHistoryStore.getState().idleReminderProgress[intervalId]
          ?.accumulatedAwakeMilliseconds,
      ).toBe(5 * 60_000),
    );
    const persistedHistory = localStorage.getItem("session-history-storage");

    stopCoordinator?.();
    stopCoordinator = undefined;
    useSessionHistoryStore.setState({ idleReminderProgress: {} });
    if (persistedHistory) {
      localStorage.setItem("session-history-storage", persistedHistory);
    }
    await startSupportedCoordinator();
    const listener = vi.fn();
    unsubscribeIdleReminder = subscribeToIdleReminder(listener);

    reportIdleReminderTime(
      intervalId,
      "second-tab",
      startedAt + 5 * 60_000,
      startedAt + 10 * 60_000,
    );
    await waitFor(() => expect(listener).toHaveBeenCalledTimes(1));

    expect(
      useSessionHistoryStore.getState().idleReminderProgress[intervalId],
    ).toMatchObject({
      accumulatedAwakeMilliseconds: 10 * 60_000,
      reminded: true,
    });
    reportIdleReminderTime(
      intervalId,
      "second-tab",
      startedAt + 10 * 60_000,
      startedAt + 11 * 60_000,
    );
    await new Promise((resolve) => setTimeout(resolve, 0));
    expect(listener).toHaveBeenCalledTimes(1);
  });
});
