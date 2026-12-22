import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";

const mockAxiosPost = vi.hoisted(() => vi.fn());
vi.mock("@/config/axios", () => ({
  default: { post: mockAxiosPost },
}));

const mockPostMessage = vi.fn();
const mockBroadcastChannels: MockBroadcastChannel[] = [];
class MockBroadcastChannel {
  onmessage: ((event: MessageEvent) => void) | null = null;
  postMessage = mockPostMessage;
  addEventListener = vi.fn();
  removeEventListener = vi.fn();
  close = vi.fn();

  constructor() {
    mockBroadcastChannels.push(this);
  }
}
Object.defineProperty(globalThis, "BroadcastChannel", {
  value: MockBroadcastChannel,
  writable: true,
  configurable: true,
});

const mockLockRequest = vi.fn();
Object.defineProperty(navigator, "locks", {
  value: { request: mockLockRequest },
  writable: true,
  configurable: true,
});

import { useSyncStore } from "@/features/sync/stores/sync-store";
import {
  createIdleStopwatchState,
  useCountdownTimerStore,
} from "@/features/countdown-timer/stores/countdown-store";
import { useBackgroundStore } from "@/features/backgrounds/stores/background-store";
import { syncAdapters } from "@/features/sync/services/sync-registry";
import { useThemeStore } from "@/stores/theme";
import {
  startSyncCoordinator,
  requestSyncNow,
} from "@/features/sync/services/sync-coordinator";

let stopCoordinator: (() => void) | undefined;
let postSyncResolve: (value: unknown) => void;
let postSyncPromise: Promise<unknown>;
let previousThemeSyncInitialized: boolean | undefined;

beforeEach(() => {
  localStorage.clear();
  useSyncStore.getState().reset();
  vi.clearAllMocks();
  mockBroadcastChannels.length = 0;
  mockLockRequest.mockImplementation((_name: string, callback: () => void) => {
    callback();
    return Promise.resolve();
  });
  postSyncPromise = new Promise((resolve) => {
    postSyncResolve = resolve;
  });
  mockAxiosPost.mockResolvedValue(postSyncPromise as never);
});

afterEach(() => {
  if (stopCoordinator) {
    stopCoordinator();
    stopCoordinator = undefined;
  }
  if (previousThemeSyncInitialized !== undefined) {
    useThemeStore.setState({
      themeSyncInitialized: previousThemeSyncInitialized,
    });
    previousThemeSyncInitialized = undefined;
  }
  vi.restoreAllMocks();
  vi.useRealTimers();
});

describe("sync coordinator clock offset", () => {
  it("uses request send time to calculate the clock offset", async () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-12-06T00:00:00.000Z"));

    useSyncStore.setState({ lastSyncVersion: 5 });

    stopCoordinator = startSyncCoordinator();
    requestSyncNow();
    // Fire the due immediate flush timer without advancing the fake clock,
    // so runSync reads sentAt while Date.now() is still the start time.
    vi.runOnlyPendingTimers();
    expect(mockAxiosPost).toHaveBeenCalledTimes(1);

    // runSync is now suspended waiting on postSync. Move the clock forward
    // 100 ms, then resolve the response with a serverTime 5000 ms after the
    // start time.
    vi.advanceTimersByTime(100);
    postSyncResolve({
      data: {
        success: true,
        data: {
          serverVersion: 6,
          serverTime: "2026-12-06T00:00:05.000Z",
          conflicts: [],
        },
      },
    });

    // Flush the microtask chain: postSync resolves sendOnce, which resolves
    // postSync, which resumes runSync and applies the result.
    for (let i = 0; i < 8; i += 1) {
      await Promise.resolve();
    }

    const store = useSyncStore.getState();
    // AC-21: the clock offset uses the local time when the request was sent.
    expect(store.clockOffsetMs).toBe(5000);
  });

  it("calculates the migration offset from request send time", async () => {
    vi.useFakeTimers();
    const localTimeAtSend = Date.parse("2026-12-06T00:00:00.000Z");
    vi.setSystemTime(localTimeAtSend);

    stopCoordinator = startSyncCoordinator();
    expect(mockAxiosPost).toHaveBeenCalledTimes(1);

    vi.advanceTimersByTime(100);
    postSyncResolve({
      data: {
        success: true,
        data: {
          serverVersion: 1,
          serverTime: "2026-12-06T00:00:05.000Z",
          conflicts: [],
        },
      },
    });

    for (let i = 0; i < 8; i += 1) await Promise.resolve();

    expect(useSyncStore.getState().clockOffsetMs).toBe(5000);
  });

  it("applies the leader clock offset in follower tabs", async () => {
    const clockOffsetMs = 15_000;
    useSyncStore.setState({ lastSyncVersion: 5 });
    mockLockRequest.mockImplementation(() => new Promise(() => {}));

    stopCoordinator = startSyncCoordinator();

    const channel = mockBroadcastChannels[0];
    if (!channel) throw new Error("The follower broadcast channel is missing.");
    const tasksAdapter = syncAdapters.find(
      (adapter) => adapter.key === "tasks",
    );
    if (!tasksAdapter) throw new Error("The tasks adapter is missing.");
    const applySpy = vi.spyOn(tasksAdapter, "apply");

    channel.onmessage?.(
      new MessageEvent("message", {
        data: {
          type: "SYNC_COMPLETE",
          state: { tasks: [] },
          version: 6,
          serverTime: "2026-12-06T00:00:15.000Z",
          clockOffsetMs,
        },
      }),
    );

    for (let i = 0; i < 8; i += 1) await Promise.resolve();

    expect(applySpy).toHaveBeenCalledWith([], { clockOffsetMs });
    expect(useSyncStore.getState().clockOffsetMs).toBe(clockOffsetMs);
  });

  it("uses server time when a legacy follower completion omits the offset", async () => {
    vi.useFakeTimers();
    const localReceiptTime = Date.parse("2026-12-06T00:00:10.000Z");
    vi.setSystemTime(localReceiptTime);
    previousThemeSyncInitialized =
      useThemeStore.getState().themeSyncInitialized;
    useThemeStore.setState({ themeSyncInitialized: true });
    useSyncStore.setState({ lastSyncVersion: 5 });

    let acquireLock: (() => void) | undefined;
    mockLockRequest.mockImplementation(
      (_name: string, callback: () => void) => {
        acquireLock = callback;
        return new Promise(() => {});
      },
    );

    stopCoordinator = startSyncCoordinator();
    const channel = mockBroadcastChannels[0];
    if (!channel) throw new Error("The follower broadcast channel is missing.");

    channel.onmessage?.(
      new MessageEvent("message", {
        data: {
          type: "SYNC_COMPLETE",
          state: { tasks: [] },
          version: 6,
          serverTime: "2026-12-06T00:00:15.000Z",
        },
      }),
    );

    for (let i = 0; i < 8; i += 1) await Promise.resolve();

    useSyncStore.getState().enqueue([
      {
        clientId: "queued-task",
        feature: "tasks",
        op: "upsert",
        entity: {
          id: "queued-task",
          updatedAt: "2026-12-06T00:00:00.000Z",
        },
        queuedAt: localReceiptTime,
      },
    ]);

    if (!acquireLock) throw new Error("The follower lock request is missing.");
    acquireLock();
    requestSyncNow();
    vi.runOnlyPendingTimers();

    expect(mockAxiosPost).toHaveBeenCalledTimes(1);
    const requestBody = mockAxiosPost.mock.calls[0][1] as Record<
      string,
      Array<Record<string, unknown>>
    >;
    expect(requestBody.tasks).toEqual([
      {
        id: "queued-task",
        updatedAt: "2026-12-06T00:00:05.000Z",
      },
    ]);
  });
});

describe("active timer sync coordination", () => {
  it("keeps queued singleton partial updates for the server to merge", async () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-12-06T00:00:00.000Z"));
    useSyncStore.setState({ lastSyncVersion: 5 });
    useCountdownTimerStore.setState({ activeTimerSnapshot: null });
    useSyncStore.getState().enqueue([
      {
        clientId: "timer-first",
        feature: "activeTimer",
        op: "upsert",
        entity: {
          transitionId: "11111111-1111-4111-8111-111111111111",
          updatedAt: "2026-12-06T00:00:00.000Z",
        },
        queuedAt: 1,
      },
      {
        clientId: "timer-latest",
        feature: "activeTimer",
        op: "upsert",
        entity: {
          transitionId: "22222222-2222-4222-8222-222222222222",
          updatedAt: "2026-12-06T00:00:01.000Z",
        },
        queuedAt: 2,
      },
    ]);

    stopCoordinator = startSyncCoordinator();
    requestSyncNow();
    vi.runOnlyPendingTimers();

    const requestBody = mockAxiosPost.mock.calls[0][1] as Record<
      string,
      unknown
    >;
    expect(requestBody.activeTimer).toEqual([
      {
        transitionId: "11111111-1111-4111-8111-111111111111",
        updatedAt: "2026-12-06T00:00:00.000Z",
      },
      {
        transitionId: "22222222-2222-4222-8222-222222222222",
        updatedAt: "2026-12-06T00:00:01.000Z",
      },
    ]);

    postSyncResolve({
      data: {
        success: true,
        data: {
          serverVersion: 6,
          serverTime: "2026-12-06T00:00:05.000Z",
          conflicts: [],
        },
      },
    });
    for (let i = 0; i < 30; i += 1) await Promise.resolve();
  });

  it("requests and marks the initial background reconciliation during migration", async () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-12-06T00:00:00.000Z"));
    useBackgroundStore.setState({
      assets: [],
      activeBackgroundId: "stale-local",
      createdAt: 1_000,
      updatedAt: 2_000,
      backgroundSyncInitialized: false,
    });

    stopCoordinator = startSyncCoordinator();
    expect(mockAxiosPost).toHaveBeenCalledTimes(1);
    expect(mockAxiosPost.mock.calls[0][1]).toMatchObject({
      lastSyncVersion: 0,
      backgroundInitialSync: true,
    });

    postSyncResolve({
      data: {
        success: true,
        data: {
          serverVersion: 1,
          serverTime: "2026-12-06T00:00:00.000Z",
          conflicts: [],
          backgroundAssets: [
            {
              id: "asset-remote",
              title: "Remote background",
              mediaType: "image",
              contentType: "image/png",
              sizeBytes: 123,
              createdAt: "2026-12-06T00:00:00.000Z",
              updatedAt: "2026-12-06T00:00:00.000Z",
            },
          ],
          backgroundSettings: null,
        },
      },
    });
    for (let i = 0; i < 30; i += 1) await Promise.resolve();

    expect(useBackgroundStore.getState()).toMatchObject({
      assets: [{ id: "asset-remote" }],
      activeBackgroundId: null,
      backgroundSyncInitialized: true,
    });
  });
  it("omits an untouched timer snapshot from first sign in migration", async () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-12-06T00:00:00.000Z"));
    useCountdownTimerStore.setState({ activeTimerSnapshot: null });

    stopCoordinator = startSyncCoordinator();

    expect(mockAxiosPost).toHaveBeenCalledTimes(1);
    const requestBody = mockAxiosPost.mock.calls[0][1] as Record<
      string,
      unknown
    >;
    expect(requestBody).not.toHaveProperty("activeTimer");

    postSyncResolve({
      data: {
        success: true,
        data: {
          serverVersion: 1,
          serverTime: "2026-12-06T00:00:00.000Z",
          conflicts: [],
        },
      },
    });
    for (let i = 0; i < 30; i += 1) await Promise.resolve();

    expect(useSyncStore.getState().lastSyncVersion).toBe(1);
  });

  it("keeps the sync cursor when active timer apply rejects", async () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-12-06T00:00:00.000Z"));
    useSyncStore.setState({ lastSyncVersion: 5 });
    const activeTimerAdapter = syncAdapters.find(
      (adapter) => adapter.key === "activeTimer",
    )!;
    const applySpy = vi
      .spyOn(activeTimerAdapter, "apply")
      .mockRejectedValue(new Error("Timer restore failed."));

    stopCoordinator = startSyncCoordinator();
    requestSyncNow();
    vi.runOnlyPendingTimers();
    expect(mockAxiosPost).toHaveBeenCalledTimes(1);

    postSyncResolve({
      data: {
        success: true,
        data: {
          serverVersion: 6,
          serverTime: "2026-12-06T00:00:05.000Z",
          conflicts: [],
          activeTimer: {
            status: "idle",
            currentSessionType: "Focus",
            currentSessionCount: 0,
            sessionDurationSeconds: 1_500,
            sessionProgressSeconds: 0,
            segmentStartedAt: null,
            endsAt: null,
            pausedRemainingSeconds: null,
            timerRunId: null,
            activeRunDurationSeconds: null,
            adaptiveBreakOverrideSeconds: null,
            transitionId: "16161616-1616-4161-8161-161616161616",
            createdAt: "2026-12-06T00:00:00.000Z",
            updatedAt: "2026-12-06T00:00:00.000Z",
          },
        },
      },
    });
    for (let i = 0; i < 30; i += 1) await Promise.resolve();

    expect(applySpy).toHaveBeenCalledTimes(1);
    expect(useSyncStore.getState().lastSyncVersion).toBe(5);
    expect(useSyncStore.getState().lastError?.message).toBe(
      "Timer restore failed.",
    );
    applySpy.mockRestore();
  });

  it("persists remote timer state without requeuing it as a local mutation", async () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-12-06T00:00:00.000Z"));
    useSyncStore.setState({ lastSyncVersion: 5 });
    const activeTimer = {
      status: "idle",
      currentSessionType: "Focus",
      currentSessionCount: 0,
      sessionDurationSeconds: 1_500,
      sessionProgressSeconds: 0,
      segmentStartedAt: null,
      endsAt: null,
      pausedRemainingSeconds: null,
      timerRunId: null,
      activeRunDurationSeconds: null,
      adaptiveBreakOverrideSeconds: null,
      transitionId: "18181818-1818-4181-8181-181818181818",
      createdAt: "2026-12-06T00:00:00.000Z",
      updatedAt: "2026-12-06T00:00:00.000Z",
    };

    stopCoordinator = startSyncCoordinator();
    requestSyncNow();
    vi.runOnlyPendingTimers();
    postSyncResolve({
      data: {
        success: true,
        data: {
          serverVersion: 6,
          serverTime: "2026-12-06T00:00:05.000Z",
          conflicts: [],
          activeTimer,
        },
      },
    });
    for (let i = 0; i < 30; i += 1) await Promise.resolve();

    expect(useSyncStore.getState().lastSyncVersion).toBe(6);
    expect(useSyncStore.getState().outbox).toEqual([]);
    expect(useCountdownTimerStore.getState().activeTimerSnapshot).toMatchObject(
      {
        ...activeTimer,
        stopwatchState: createIdleStopwatchState(),
      },
    );
    const expectedActiveTimer = {
      ...activeTimer,
      stopwatchState: createIdleStopwatchState(),
    };
    const persistedTimer = JSON.parse(
      localStorage.getItem("countdown-timer-storage") ?? "{}",
    ) as { state?: { activeTimerSnapshot?: unknown } };
    expect(persistedTimer.state?.activeTimerSnapshot).toEqual(
      expectedActiveTimer,
    );
  });
});
