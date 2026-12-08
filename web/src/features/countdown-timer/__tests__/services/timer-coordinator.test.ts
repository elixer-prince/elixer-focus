import { waitFor } from "@testing-library/react";
import {
  dispatchTimerCommand,
  getTimerCoordinatorStatus,
  startTimerCoordinator,
} from "@/features/countdown-timer/services/timer-coordinator";
import { useCountdownTimerStore } from "@/features/countdown-timer/stores/countdown-store";
import { useSessionHistoryStore } from "@/features/countdown-timer/stores/session-history-store";
import { useSessionStore } from "@/features/countdown-timer/stores/session-store";
import { useJournalStore } from "@/features/journal/stores/journal-store";
import { getFromLocalStorage, saveToLocalStorage } from "@/utils/storage";

const channels: FakeBroadcastChannel[] = [];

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
  });
  useSessionHistoryStore.setState({
    sessions: [],
    lastCompletedSession: null,
    trackedIntervals: [],
    reflectionDraft: "",
  });
  useJournalStore.setState({ entries: [], notes: [] });
};

describe("timer coordinator", () => {
  let stopCoordinator: (() => void) | undefined;

  beforeEach(() => {
    localStorage.clear();
    channels.length = 0;
    setInitialStoreState();
  });

  afterEach(() => {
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
    const runId = useCountdownTimerStore.getState().timerRunId;

    dispatchTimerCommand({ type: "pause" });
    await waitFor(() =>
      expect(useCountdownTimerStore.getState().timerPaused).toBe(true),
    );
    expect(useCountdownTimerStore.getState().timerRunId).toBe(runId);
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

    useCountdownTimerStore.setState({ adaptiveBreakOverride: 200 / 60 });
    dispatchTimerCommand({ type: "set-timer-mode", mode: "adaptive" });

    await waitFor(() => {
      const states = channels[0].messages.filter(
        (message) => (message as { type?: string }).type === "state",
      );
      expect(states.at(-1)).toEqual(
        expect.objectContaining({
          snapshot: expect.objectContaining({
            adaptiveBreakOverride: 200 / 60,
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
});
