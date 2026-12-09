import { vi } from "vitest";

import { useSyncStore } from "@/features/sync/stores/sync-store";

beforeEach(() => {
  localStorage.clear();
  useSyncStore.getState().reset();
});

describe("sync store", () => {
  it("AC-8, AC-24: enqueues outbox mutations and marks the feature pending", () => {
    useSyncStore.getState().enqueue([
      {
        clientId: "a",
        feature: "tasks",
        op: "upsert",
        entity: { id: "1" },
        queuedAt: 1,
      },
    ]);

    expect(useSyncStore.getState().outbox).toHaveLength(1);
    expect(useSyncStore.getState().status).toBe("pending");
    expect(useSyncStore.getState().featureStatus.tasks).toBe("pending");
  });

  it("AC-8: removes sent mutations by client id", () => {
    useSyncStore.getState().enqueue([
      {
        clientId: "a",
        feature: "tasks",
        op: "upsert",
        entity: {},
        queuedAt: 1,
      },
      {
        clientId: "b",
        feature: "tasks",
        op: "upsert",
        entity: {},
        queuedAt: 1,
      },
    ]);

    useSyncStore.getState().removeByClientIds(["a"]);

    expect(useSyncStore.getState().outbox.map((item) => item.clientId)).toEqual(
      ["b"],
    );
  });

  it("AC-6, AC-21: applies the sync result, version, and clock offset", () => {
    const sentAt = Date.parse("2026-12-06T00:00:00.000Z");
    const serverTime = "2026-12-06T00:00:05.000Z";

    useSyncStore.getState().applySyncResult({
      version: 7,
      serverTime,
      sentAt,
      features: ["tasks"],
    });

    const state = useSyncStore.getState();
    expect(state.lastSyncVersion).toBe(7);
    expect(state.clockOffsetMs).toBe(5000);
    expect(state.status).toBe("synced");
    expect(state.featureStatus.tasks).toBe("synced");
  });

  it("AC-21: warns when clock skew exceeds 30 seconds", () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});

    useSyncStore.getState().applySyncResult({
      version: 8,
      serverTime: "2026-12-06T00:02:00.000Z",
      sentAt: Date.parse("2026-12-06T00:00:00.000Z"),
      features: ["tasks"],
    });

    expect(warn).toHaveBeenCalledWith(expect.stringContaining("Clock skew"));
    warn.mockRestore();
  });

  it("AC-21: does not warn when clock skew is under 30 seconds", () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});

    useSyncStore.getState().applySyncResult({
      version: 8,
      serverTime: "2026-12-06T00:00:20.000Z",
      sentAt: Date.parse("2026-12-06T00:00:00.000Z"),
      features: ["tasks"],
    });

    expect(warn).not.toHaveBeenCalled();
    warn.mockRestore();
  });

  it("AC-24: records the error subtype", () => {
    useSyncStore.getState().setError({
      subtype: "rate_limited",
      message: "Too many sync requests.",
      at: 1,
    });

    expect(useSyncStore.getState().status).toBe("error");
    expect(useSyncStore.getState().lastError?.subtype).toBe("rate_limited");
  });

  it("AC-12: reset clears the outbox, version, and status", () => {
    useSyncStore.getState().enqueue([
      {
        clientId: "a",
        feature: "tasks",
        op: "upsert",
        entity: {},
        queuedAt: 1,
      },
    ]);
    useSyncStore.getState().applySyncResult({
      version: 3,
      serverTime: "2026-12-06T00:00:00.000Z",
      sentAt: 0,
      features: ["tasks"],
    });

    useSyncStore.getState().reset();

    expect(useSyncStore.getState()).toMatchObject({
      outbox: [],
      lastSyncVersion: 0,
      status: "pending",
      lastSyncedAt: null,
    });
  });
});
