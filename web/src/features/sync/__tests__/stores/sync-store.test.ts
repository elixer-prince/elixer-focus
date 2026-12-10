import {
  useSyncStore,
  type SyncOutboxItem,
} from "@/features/sync/stores/sync-store";

const createOutboxItem = (overrides: Partial<SyncOutboxItem> = {}) => ({
  clientId: "task-1",
  feature: "tasks",
  op: "upsert" as const,
  entity: { id: "task-1", title: "Focus" },
  queuedAt: 1_000,
  ...overrides,
});

describe("sync store persistence", () => {
  beforeEach(() => {
    localStorage.clear();
    useSyncStore.setState({
      outbox: [],
      lastSyncVersion: 0,
      status: "pending",
      featureStatus: {},
      lastError: null,
      lastSyncedAt: null,
      clockOffsetMs: 0,
      isSyncing: false,
    });
  });

  it("persists queued mutations but not volatile syncing state (AC-8)", () => {
    const item = createOutboxItem();
    const state = useSyncStore.getState();

    state.enqueue([item]);
    useSyncStore.getState().setSyncing(true);

    const persisted = JSON.parse(localStorage.getItem("sync-storage") ?? "{}");
    expect(persisted.state).toMatchObject({
      outbox: [item],
      status: "pending",
      featureStatus: { tasks: "pending" },
    });
    expect(persisted.state).not.toHaveProperty("isSyncing");
  });

  it("rehydrates queued mutations from an older stored version", async () => {
    const item = createOutboxItem();
    localStorage.setItem(
      "sync-storage",
      JSON.stringify({ state: { outbox: [item] }, version: 0 }),
    );

    await useSyncStore.persist.rehydrate();

    expect(useSyncStore.getState().outbox).toEqual([item]);
  });

  it("marks completed features synced while keeping queued features pending (AC-8)", () => {
    useSyncStore.getState().enqueue([createOutboxItem()]);

    useSyncStore.getState().applySyncResult({
      version: 4,
      serverTime: "2026-12-10T10:00:00.000Z",
      clockOffsetMs: 500,
      features: ["tasks", "journal"],
    });

    expect(useSyncStore.getState()).toMatchObject({
      lastSyncVersion: 4,
      lastSyncedAt: Date.parse("2026-12-10T10:00:00.000Z"),
      clockOffsetMs: 500,
      status: "pending",
      featureStatus: { tasks: "pending", journal: "synced" },
      isSyncing: false,
    });
  });

  it("clears sync errors and pending data when reset (AC-8)", () => {
    useSyncStore.getState().enqueue([createOutboxItem()]);
    useSyncStore.getState().setError({
      subtype: "network",
      message: "Offline",
      at: 2_000,
    });

    useSyncStore.getState().reset();

    expect(useSyncStore.getState()).toMatchObject({
      outbox: [],
      lastSyncVersion: 0,
      status: "pending",
      featureStatus: {},
      lastError: null,
      lastSyncedAt: null,
      clockOffsetMs: 0,
      isSyncing: false,
    });
  });
});
