import { getSyncState, useSyncStore } from "./sync-store";

const makeItem = (overrides: Record<string, unknown> = {}) => ({
  clientId: "c1",
  feature: "tasks",
  op: "upsert" as const,
  entity: { id: "t1" },
  queuedAt: 1,
  ...overrides,
});

describe("sync-store", () => {
  beforeEach(() => {
    getSyncState().reset();
    jest.spyOn(console, "warn").mockImplementation(() => undefined);
  });

  afterEach(() => {
    jest.restoreAllMocks();
  });

  it("enqueues items and marks the store and feature pending", () => {
    getSyncState().enqueue([makeItem()]);

    const state = getSyncState();
    expect(state.outbox).toHaveLength(1);
    expect(state.status).toBe("pending");
    expect(state.featureStatus.tasks).toBe("pending");
  });

  it("removes only the outbox items whose client ids match", () => {
    getSyncState().enqueue([
      makeItem({ clientId: "a" }),
      makeItem({ clientId: "b" }),
    ]);

    getSyncState().removeByClientIds(["a"]);

    expect(getSyncState().outbox.map((item) => item.clientId)).toEqual(["b"]);
  });

  it("stores the clock offset from server time and marks features synced", () => {
    const sentAt = 1_000_000;
    const serverTime = new Date(sentAt + 2_000).toISOString();

    getSyncState().applySyncResult({
      version: 7,
      serverTime,
      sentAt,
      features: ["tasks"],
    });

    const state = getSyncState();
    expect(state.lastSyncVersion).toBe(7);
    expect(state.clockOffsetMs).toBe(2_000);
    expect(state.featureStatus.tasks).toBe("synced");
    expect(state.status).toBe("synced");
  });

  it("warns when the clock offset is larger than the skew threshold", () => {
    const sentAt = 1_000_000;
    const serverTime = new Date(sentAt + 120_000).toISOString();

    getSyncState().applySyncResult({
      version: 1,
      serverTime,
      sentAt,
      features: [],
    });

    expect(console.warn).toHaveBeenCalled();
  });

  it("keeps status pending when the outbox still has items after a sync", () => {
    getSyncState().enqueue([makeItem()]);
    const sentAt = 1_000_000;

    getSyncState().applySyncResult({
      version: 2,
      serverTime: new Date(sentAt).toISOString(),
      sentAt,
      features: ["tasks"],
    });

    const state = getSyncState();
    expect(state.status).toBe("pending");
    expect(state.featureStatus.tasks).toBe("pending");
  });

  it("records an error and clears the syncing flag", () => {
    useSyncStore.setState({ isSyncing: true });

    getSyncState().setError({
      subtype: "network",
      message: "offline",
      at: 5,
    });

    const state = getSyncState();
    expect(state.status).toBe("error");
    expect(state.lastError?.subtype).toBe("network");
    expect(state.isSyncing).toBe(false);
  });

  it("reset clears the outbox, version, and error back to the initial state", () => {
    getSyncState().enqueue([makeItem()]);
    getSyncState().setError({ subtype: "server_error", message: "x", at: 1 });
    useSyncStore.setState({ lastSyncVersion: 9, clockOffsetMs: 500 });

    getSyncState().reset();

    const state = getSyncState();
    expect(state.outbox).toEqual([]);
    expect(state.lastSyncVersion).toBe(0);
    expect(state.lastError).toBeNull();
    expect(state.clockOffsetMs).toBe(0);
    expect(state.status).toBe("pending");
  });
});
