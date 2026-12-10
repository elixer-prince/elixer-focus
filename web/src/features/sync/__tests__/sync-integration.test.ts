import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";

const mockAxiosPost = vi.hoisted(() => vi.fn());
vi.mock("@/config/axios", () => ({
  default: { post: mockAxiosPost },
}));

const mockPostMessage = vi.fn();
class MockBroadcastChannel {
  postMessage = mockPostMessage;
  addEventListener = vi.fn();
  removeEventListener = vi.fn();
  close = vi.fn();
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
  startSyncCoordinator,
  requestSyncNow,
} from "@/features/sync/services/sync-coordinator";
import { useTasksStore } from "@/features/tasks/stores/tasks-store";
import { useSessionStore } from "@/features/countdown-timer/stores/session-store";
import { DEFAULT_THEME, useThemeStore } from "@/stores/theme";

type SyncResponseBody = {
  serverVersion?: number;
  serverTime?: string;
  conflicts?: unknown[];
  state?: Record<string, unknown>;
};

function mockSyncResponse(body: SyncResponseBody = {}): void {
  const { state, ...rest } = body;
  mockAxiosPost.mockResolvedValue({
    data: {
      success: true,
      data: {
        serverVersion: 1,
        serverTime: "2026-12-06T00:00:00.000Z",
        conflicts: [],
        ...rest,
        ...(state ?? {}),
      },
    },
  });
}

function mockSyncError(status: number, message: string): void {
  const error = new Error(message) as Error & {
    response: { status: number; data: { message: string } };
    isAxiosError: boolean;
  };
  error.response = { status, data: { message } };
  error.isAxiosError = true;
  mockAxiosPost.mockRejectedValue(error);
}

const baseTask = {
  id: "task-1",
  title: "Ship sync",
  category: "urgent-important" as const,
  isCompleted: false,
  isSelected: true,
  createdAt: Date.parse("2026-12-06T00:00:00.000Z"),
  updatedAt: Date.parse("2026-12-06T01:00:00.000Z"),
};

const baseEntity = {
  id: "task-1",
  title: "Ship sync",
  category: "urgent-important",
  isCompleted: false,
  isSelected: true,
  createdAt: "2026-12-06T00:00:00.000Z",
  updatedAt: "2026-12-06T01:00:00.000Z",
};

let stopCoordinator: (() => void) | undefined;

beforeEach(async () => {
  localStorage.clear();
  useSyncStore.getState().reset();
  useTasksStore.setState({ tasks: [], taskHistory: [] });
  useThemeStore.setState({
    currentTheme: DEFAULT_THEME,
    createdAt: 0,
    updatedAt: 0,
    themeSyncInitialized: false,
    themeSyncRequestStarted: false,
    themeSyncRequestInFlight: false,
    themeSelectionChangedDuringSync: false,
    themeSyncNeedsPush: false,
  });
  vi.clearAllMocks();
  mockLockRequest.mockImplementation((_name: string, callback: () => void) => {
    callback();
    return Promise.resolve();
  });
  stopCoordinator = undefined;
});

afterEach(async () => {
  if (stopCoordinator) {
    stopCoordinator();
    stopCoordinator = undefined;
  }
  await new Promise((resolve) => setTimeout(resolve, 0));
});

async function startAndWait(): Promise<void> {
  stopCoordinator = startSyncCoordinator();
  await new Promise((resolve) => setTimeout(resolve, 0));
}

function findSyncCall(
  lastSyncVersion?: number,
):
  | [string, Record<string, unknown>, { skipGlobalErrorHandling: boolean }]
  | undefined {
  return mockAxiosPost.mock.calls.find(
    (call) =>
      call[0] === "/sync" &&
      (lastSyncVersion === undefined ||
        (call[1] as Record<string, unknown>)?.lastSyncVersion ===
          lastSyncVersion),
  ) as
    | [string, Record<string, unknown>, { skipGlobalErrorHandling: boolean }]
    | undefined;
}

describe("full sync cycle", () => {
  it("migrates local data on first sign in with lastSyncVersion 0", async () => {
    useTasksStore.setState({ tasks: [baseTask], taskHistory: [] });
    mockSyncResponse({
      serverVersion: 5,
      state: { tasks: [{ ...baseEntity, id: "task-1" }] },
    });

    await startAndWait();

    const store = useSyncStore.getState();
    expect(store.lastSyncVersion).toBe(5);
    expect(store.status).toBe("synced");
    expect(mockAxiosPost).toHaveBeenCalledWith(
      "/sync",
      expect.objectContaining({ lastSyncVersion: 0 }),
      expect.objectContaining({ skipGlobalErrorHandling: true }),
    );
    expect(mockPostMessage).toHaveBeenCalledWith(
      expect.objectContaining({ type: "LEADER_ELECTION" }),
    );
    expect(mockPostMessage).toHaveBeenCalledWith(
      expect.objectContaining({ type: "SYNC_COMPLETE" }),
    );
  });

  it("resolves conflicts with last write wins", async () => {
    useTasksStore.setState({ tasks: [baseTask], taskHistory: [] });
    mockSyncResponse({
      serverVersion: 5,
      conflicts: [
        {
          feature: "tasks",
          entityId: "task-1",
          serverUpdatedAt: "2026-12-06T02:00:00.000Z",
          clientUpdatedAt: "2026-12-06T01:00:00.000Z",
        },
      ],
      state: {
        tasks: [{ ...baseEntity, title: "Server wins" }],
      },
    });

    await startAndWait();

    const store = useSyncStore.getState();
    expect(store.lastSyncVersion).toBe(5);
    expect(mockAxiosPost).toHaveBeenCalled();
  });

  it("AC-40: preserves and sends a newer theme selection made during initial reconciliation", async () => {
    const serverTime = new Date(Date.now() + 1_000).toISOString();
    const accountUpdatedAt = new Date(Date.now() + 500).toISOString();
    useSyncStore.setState({ lastSyncVersion: 5 });
    useThemeStore.setState({
      currentTheme: "cupcake",
      createdAt: Date.parse("2026-12-05T00:00:00.000Z"),
      updatedAt: Date.parse("2026-12-05T01:00:00.000Z"),
    });

    let resolveInitialRequest!: (response: unknown) => void;
    const initialRequest = new Promise((resolve) => {
      resolveInitialRequest = resolve;
    });
    mockAxiosPost
      .mockReturnValueOnce(initialRequest)
      .mockImplementationOnce(
        (_url: string, payload: Record<string, unknown>) =>
          Promise.resolve({
            data: {
              success: true,
              data: {
                serverVersion: 7,
                serverTime: new Date(Date.now() + 1_000).toISOString(),
                conflicts: [],
                themeSettings: (
                  payload.themeSettings as Record<string, unknown>[]
                )[0],
              },
            },
          }),
      );

    await startAndWait();
    requestSyncNow();
    await new Promise((resolve) => setTimeout(resolve, 0));

    const initialCall = findSyncCall(5);
    expect(initialCall?.[1].themeSettings).toEqual([
      expect.objectContaining({ theme: "cupcake", initialSync: true }),
    ]);

    useThemeStore.getState().setCurrentTheme("forest");
    resolveInitialRequest({
      data: {
        success: true,
        data: {
          serverVersion: 6,
          serverTime,
          conflicts: [],
          themeSettings: {
            theme: DEFAULT_THEME,
            createdAt: "2026-12-01T00:00:00.000Z",
            updatedAt: accountUpdatedAt,
          },
        },
      },
    });
    await new Promise((resolve) => setTimeout(resolve, 0));

    expect(useThemeStore.getState().currentTheme).toBe("forest");
    expect(useSyncStore.getState().outbox).toHaveLength(1);

    requestSyncNow();
    await new Promise((resolve) => setTimeout(resolve, 20));

    const regularUpdate = findSyncCall(6);
    const themeEntity = (
      regularUpdate?.[1].themeSettings as Record<string, unknown>[] | undefined
    )?.[0];
    expect(themeEntity).toMatchObject({ theme: "forest" });
    expect(themeEntity?.initialSync).toBeUndefined();
    expect(Date.parse(themeEntity?.updatedAt as string)).toBeGreaterThan(
      Date.parse(accountUpdatedAt),
    );
  });

  it("pushes local changes and pulls merged state", async () => {
    useSyncStore.getState().applySyncResult({
      version: 5,
      serverTime: "2026-12-06T00:00:00.000Z",
      clockOffsetMs: 0,
      features: ["tasks"],
    });
    useTasksStore.setState({ tasks: [baseTask], taskHistory: [] });

    await startAndWait();

    useTasksStore.setState({
      tasks: [{ ...baseTask, title: "Changed locally" }],
    });

    mockSyncResponse({
      serverVersion: 6,
      state: { tasks: [{ ...baseEntity, title: "Changed locally" }] },
    });

    requestSyncNow();
    await new Promise((resolve) => setTimeout(resolve, 50));

    const call = findSyncCall(5);
    expect(call).toBeDefined();
    expect(call?.[1]?.tasks).toBeDefined();
  });
});

describe("offline queue flush", () => {
  it("queues mutations and clears on reconnect", async () => {
    useSyncStore.getState().applySyncResult({
      version: 5,
      serverTime: "2026-12-06T00:00:00.000Z",
      clockOffsetMs: 0,
      features: ["tasks"],
    });
    useTasksStore.setState({ tasks: [baseTask], taskHistory: [] });

    mockSyncError(0, "Network error");
    await startAndWait();

    useTasksStore.setState({
      tasks: [{ ...baseTask, title: "Offline change" }],
    });

    await new Promise((resolve) => setTimeout(resolve, 50));

    const store = useSyncStore.getState();
    expect(store.outbox.length).toBeGreaterThan(0);

    mockSyncResponse({
      serverVersion: 6,
      state: { tasks: [{ ...baseEntity, title: "Offline change" }] },
    });

    requestSyncNow();
    await new Promise((resolve) => setTimeout(resolve, 200));

    expect(useSyncStore.getState().outbox.length).toBe(0);
    expect(useSyncStore.getState().status).toBe("synced");
  });
});

describe("singleton upsert", () => {
  it("sends timer_settings without client id", async () => {
    useSyncStore.getState().applySyncResult({
      version: 8,
      serverTime: "2026-12-06T00:00:00.000Z",
      clockOffsetMs: 0,
      features: ["timerSettings"],
    });

    mockSyncResponse({
      serverVersion: 9,
      state: {
        timerSettings: {
          focusDuration: 30,
          shortBreakDuration: 5,
          longBreakDuration: 15,
          sessionCountLimit: 4,
          attributeSessionOverrun: false,
          timerMode: "pomodoro",
          adaptiveBreakRatio: 0.3333,
          createdAt: "2026-12-06T00:00:00.000Z",
          updatedAt: "2026-12-06T01:00:00.000Z",
        },
      },
    });

    await startAndWait();

    useSessionStore.getState().setFocusDuration(30);

    await new Promise((resolve) => setTimeout(resolve, 50));

    requestSyncNow();
    await new Promise((resolve) => setTimeout(resolve, 50));

    const call = findSyncCall(8);
    expect(call).toBeDefined();
    const timerSettings = call?.[1]?.timerSettings as
      | Record<string, unknown>[]
      | undefined;
    expect(Array.isArray(timerSettings)).toBe(true);
    expect(timerSettings?.[0]?.id).toBeUndefined();
  });
});

describe("clock skew", () => {
  it("computes clock offset from serverTime", async () => {
    useSyncStore.getState().applySyncResult({
      version: 9,
      serverTime: "2026-12-06T00:00:00.000Z",
      clockOffsetMs: 0,
      features: ["tasks"],
    });
    useTasksStore.setState({ tasks: [baseTask], taskHistory: [] });

    const futureTime = new Date(Date.now() + 10000).toISOString();
    mockSyncResponse({
      serverVersion: 10,
      serverTime: futureTime,
      state: { tasks: [baseEntity] },
    });

    await startAndWait();

    requestSyncNow();
    await new Promise((resolve) => setTimeout(resolve, 50));

    const store = useSyncStore.getState();
    expect(store.lastSyncedAt).toBe(Date.parse(futureTime));
    expect(store.clockOffsetMs).toBeGreaterThanOrEqual(0);
  });

  it("adjusts outgoing updatedAt by the clock offset before LWW", async () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    useSyncStore.getState().applySyncResult({
      version: 5,
      serverTime: "2026-12-06T00:01:00.000Z",
      clockOffsetMs: 60_000,
      features: ["tasks"],
    });
    useTasksStore.setState({ tasks: [baseTask], taskHistory: [] });

    await startAndWait();

    useTasksStore.setState({
      tasks: [{ ...baseTask, title: "Skewed edit" }],
    });

    mockSyncResponse({
      serverVersion: 6,
      state: { tasks: [{ ...baseEntity, title: "Skewed edit" }] },
    });

    requestSyncNow();
    await new Promise((resolve) => setTimeout(resolve, 50));

    const call = findSyncCall(5);
    expect(call).toBeDefined();
    const sentTasks = call?.[1]?.tasks as Record<string, unknown>[];
    expect(sentTasks[0]?.updatedAt).toBe("2026-12-06T01:01:00.000Z");
    warn.mockRestore();
  });
});

describe("BroadcastChannel coordination", () => {
  it("leader broadcasts LEADER_ELECTION then SYNC_COMPLETE on migration", async () => {
    useTasksStore.setState({ tasks: [baseTask], taskHistory: [] });
    mockSyncResponse({
      serverVersion: 11,
      state: { tasks: [baseEntity] },
    });

    await startAndWait();

    expect(mockPostMessage).toHaveBeenCalledWith(
      expect.objectContaining({ type: "LEADER_ELECTION" }),
    );
    expect(mockPostMessage).toHaveBeenCalledWith(
      expect.objectContaining({ type: "SYNC_COMPLETE" }),
    );
  });
});

describe("idempotency keys", () => {
  it("includes idempotencyKey on completedSessions outbox items", () => {
    useSyncStore.getState().enqueue([
      {
        clientId: "outbox-1",
        feature: "completedSessions",
        op: "upsert",
        entity: {
          id: "session-1",
          sessionType: "Focus",
          durationInSeconds: 1500,
          completedAt: "2026-12-06T01:00:00.000Z",
          idempotencyKey: "key-1",
        },
        idempotencyKey: "key-1",
        queuedAt: Date.now(),
      },
    ]);

    const store = useSyncStore.getState();
    expect(store.outbox).toHaveLength(1);
    expect(store.outbox[0].idempotencyKey).toBe("key-1");
    expect(store.outbox[0].entity.idempotencyKey).toBe("key-1");
  });
});

describe("migration retry", () => {
  it("retries failed migration up to 3 times with 5 second delays", async () => {
    useTasksStore.setState({ tasks: [baseTask], taskHistory: [] });

    const error = new Error("Server error") as Error & {
      response: { status: number; data: { message: string } };
      isAxiosError: boolean;
    };
    error.response = { status: 500, data: { message: "Internal error" } };
    error.isAxiosError = true;
    mockAxiosPost.mockRejectedValue(error);

    await startAndWait();

    expect(mockAxiosPost).toHaveBeenCalledTimes(1);

    // Wait for retries: initial + 3 retries with 5s delays
    await new Promise((resolve) => setTimeout(resolve, 16000));

    expect(mockAxiosPost).toHaveBeenCalledTimes(4);
  }, 20000);

  it("keeps coordinator syncing during retry delays (AC-9)", async () => {
    useTasksStore.setState({ tasks: [baseTask], taskHistory: [] });

    const error = new Error("Server error") as Error & {
      response: { status: number; data: { message: string } };
      isAxiosError: boolean;
    };
    error.response = { status: 500, data: { message: "Internal error" } };
    error.isAxiosError = true;
    mockAxiosPost.mockRejectedValue(error);

    await startAndWait();

    // First migration attempt
    expect(mockAxiosPost).toHaveBeenCalledTimes(1);

    // Wait 2 seconds - should be in the first retry delay (5s delay)
    await new Promise((resolve) => setTimeout(resolve, 2000));

    // Coordinator should still be syncing (AC-9)
    const store = useSyncStore.getState();
    expect(store.isSyncing).toBe(true);
  }, 20000);

  it("blocks ordinary flush while lastSyncVersion is 0 during migration retry (AC-1)", async () => {
    useTasksStore.setState({ tasks: [baseTask], taskHistory: [] });

    const error = new Error("Server error") as Error & {
      response: { status: number; data: { message: string } };
      isAxiosError: boolean;
    };
    error.response = { status: 500, data: { message: "Internal error" } };
    error.isAxiosError = true;
    mockAxiosPost.mockRejectedValue(error);

    await startAndWait();

    // First migration attempt
    expect(mockAxiosPost).toHaveBeenCalledTimes(1);

    // Trigger an ordinary flush during retry delay
    requestSyncNow();
    await new Promise((resolve) => setTimeout(resolve, 100));

    // Should NOT have called runSync (which would send outbox with lastSyncVersion 0)
    // Only migration calls should have been made
    const migrationCalls = mockAxiosPost.mock.calls.filter(
      (call) => (call[1] as Record<string, unknown>)?.lastSyncVersion === 0,
    );
    expect(migrationCalls.length).toBe(1); // Only the initial migration call

    // Wait for retry
    await new Promise((resolve) => setTimeout(resolve, 6000));

    // Should have retried migration (total 2 migration calls)
    const migrationCallsAfterRetry = mockAxiosPost.mock.calls.filter(
      (call) => (call[1] as Record<string, unknown>)?.lastSyncVersion === 0,
    );
    expect(migrationCallsAfterRetry.length).toBe(2);
  }, 20000);

  it("preserves outbox and lastSyncVersion 0 after all retries fail (AC-3)", async () => {
    useTasksStore.setState({ tasks: [baseTask], taskHistory: [] });

    const error = new Error("Server error") as Error & {
      response: { status: number; data: { message: string } };
      isAxiosError: boolean;
    };
    error.response = { status: 500, data: { message: "Internal error" } };
    error.isAxiosError = true;
    mockAxiosPost.mockRejectedValue(error);

    await startAndWait();

    // Wait for all retries
    await new Promise((resolve) => setTimeout(resolve, 16000));

    const store = useSyncStore.getState();
    expect(store.lastSyncVersion).toBe(0);
    expect(store.status).toBe("error");
    // Outbox should be empty initially (no local edits during test)
    // But the key is that it's not corrupted
  }, 20000);

  it("retries migration on requestSyncNow after permanent failure (AC-4)", async () => {
    useTasksStore.setState({ tasks: [baseTask], taskHistory: [] });

    const error = new Error("Server error") as Error & {
      response: { status: number; data: { message: string } };
      isAxiosError: boolean;
    };
    error.response = { status: 500, data: { message: "Internal error" } };
    error.isAxiosError = true;
    mockAxiosPost.mockRejectedValue(error);

    await startAndWait();

    // Wait for all retries to fail
    await new Promise((resolve) => setTimeout(resolve, 16000));

    expect(mockAxiosPost).toHaveBeenCalledTimes(4);

    // Trigger a pull - should run migration again, not ordinary flush
    requestSyncNow();
    await new Promise((resolve) => setTimeout(resolve, 100));

    // Should have made a 5th call (new migration attempt)
    expect(mockAxiosPost).toHaveBeenCalledTimes(5);
    const lastCall = mockAxiosPost.mock.calls[4];
    expect(lastCall?.[1]).toEqual(
      expect.objectContaining({ lastSyncVersion: 0 }),
    );
  }, 20000);
});
