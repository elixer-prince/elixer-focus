import { describe, it, expect, beforeEach, vi } from "vitest";
import { renderHook } from "@testing-library/react";

const mockStartSyncCoordinator = vi.hoisted(() => vi.fn());
const mockRequestSyncNow = vi.hoisted(() => vi.fn());
const mockStop = vi.hoisted(() => vi.fn());

vi.mock("@/features/sync/services/sync-coordinator", () => ({
  startSyncCoordinator: mockStartSyncCoordinator,
  requestSyncNow: mockRequestSyncNow,
}));

const mockUseAuth = vi.hoisted(() => vi.fn());
vi.mock("@/features/auth/hooks/useAuth", () => ({
  useAuth: () => mockUseAuth(),
}));

import useSync from "@/features/sync/hooks/useSync";
import { AUTH_SESSION_INVALIDATED_EVENT } from "@/features/auth/services/auth-storage";
import { useSyncStore } from "@/features/sync/stores/sync-store";
import { useTasksStore } from "@/features/tasks/stores/tasks-store";

const baseTask = {
  id: "task-1",
  title: "Local task",
  category: "urgent-important" as const,
  isCompleted: false,
  isSelected: false,
  createdAt: Date.parse("2026-12-06T00:00:00.000Z"),
  updatedAt: Date.parse("2026-12-06T00:00:00.000Z"),
};

beforeEach(() => {
  localStorage.clear();
  vi.clearAllMocks();
  mockStartSyncCoordinator.mockReturnValue(mockStop);
  useSyncStore.getState().reset();
  useTasksStore.setState({ tasks: [], taskHistory: [] });
});

describe("useSync", () => {
  it("preserves local data for guests so guest work is never wiped", () => {
    useTasksStore.setState({ tasks: [baseTask], taskHistory: [] });
    useSyncStore.getState().enqueue([
      {
        clientId: "a",
        feature: "tasks",
        op: "upsert",
        entity: { id: "1" },
        queuedAt: 1,
      },
    ]);
    mockUseAuth.mockReturnValue({ sessionStatus: "guest" });

    renderHook(() => useSync());

    expect(useTasksStore.getState().tasks).toEqual([baseTask]);
    expect(useSyncStore.getState().outbox).toHaveLength(1);
    expect(mockStartSyncCoordinator).not.toHaveBeenCalled();
  });

  it("AC-12: wipes synced local data on sign out (authenticated to guest)", () => {
    useTasksStore.setState({ tasks: [baseTask], taskHistory: [] });
    useSyncStore.getState().enqueue([
      {
        clientId: "a",
        feature: "tasks",
        op: "upsert",
        entity: { id: "1" },
        queuedAt: 1,
      },
    ]);
    mockUseAuth.mockReturnValue({ sessionStatus: "authenticated" });
    const { rerender } = renderHook(() => useSync());

    mockUseAuth.mockReturnValue({ sessionStatus: "guest" });
    rerender();

    expect(useTasksStore.getState().tasks).toEqual([]);
    expect(useSyncStore.getState().outbox).toEqual([]);
    expect(useSyncStore.getState().lastSyncVersion).toBe(0);
  });

  it("AC-4: starts the coordinator and pulls on window focus while authenticated", () => {
    mockUseAuth.mockReturnValue({ sessionStatus: "authenticated" });

    renderHook(() => useSync());

    expect(mockStartSyncCoordinator).toHaveBeenCalledTimes(1);

    window.dispatchEvent(new Event("focus"));

    expect(mockRequestSyncNow).toHaveBeenCalledTimes(1);
  });

  it("AC-4: pulls when the document becomes visible", () => {
    mockUseAuth.mockReturnValue({ sessionStatus: "authenticated" });
    renderHook(() => useSync());

    Object.defineProperty(document, "visibilityState", {
      value: "visible",
      configurable: true,
    });
    document.dispatchEvent(new Event("visibilitychange"));

    expect(mockRequestSyncNow).toHaveBeenCalledTimes(1);
  });

  it("AC-12: wipes synced data and stops the coordinator when the session is invalidated", () => {
    useTasksStore.setState({ tasks: [baseTask], taskHistory: [] });
    mockUseAuth.mockReturnValue({ sessionStatus: "authenticated" });
    renderHook(() => useSync());

    window.dispatchEvent(new Event(AUTH_SESSION_INVALIDATED_EVENT));

    expect(useTasksStore.getState().tasks).toEqual([]);
    expect(mockStop).toHaveBeenCalledTimes(1);
  });
});
