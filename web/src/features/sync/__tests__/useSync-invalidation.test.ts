import { describe, it, expect, beforeEach, vi } from "vitest";
import { renderHook } from "@testing-library/react";

const mockAxiosPost = vi.hoisted(() => vi.fn());
vi.mock("@/config/axios", () => ({
  default: { post: mockAxiosPost },
}));

const mockUseAuth = vi.hoisted(() => vi.fn());
vi.mock("@/features/auth/hooks/useAuth", () => ({
  useAuth: () => mockUseAuth(),
}));

vi.mock("@/features/countdown-timer/hooks/useTimerCoordinator", () => ({
  useTimerCoordinatorStatus: () => ({
    ready: true,
    supported: true,
    isCoordinator: true,
  }),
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

import useSync from "@/features/sync/hooks/useSync";
import { AUTH_SESSION_INVALIDATED_EVENT } from "@/features/auth/services/auth-storage";
import { useSyncStore } from "@/features/sync/stores/sync-store";
import { useTasksStore } from "@/features/tasks/stores/tasks-store";
import { useProfileStore } from "@/features/profile/stores/profile-store";
import { useSessionStore } from "@/features/countdown-timer/stores/session-store";
import { useSleepScheduleStore } from "@/features/sleep-schedule/stores/sleep-schedule-store";

const baseTask = {
  id: "task-1",
  title: "Synced task",
  category: "urgent-important" as const,
  isCompleted: false,
  isSelected: false,
  createdAt: Date.parse("2026-12-06T00:00:00.000Z"),
  updatedAt: Date.parse("2026-12-06T00:00:00.000Z"),
};

beforeEach(() => {
  localStorage.clear();
  vi.clearAllMocks();
  mockUseAuth.mockReturnValue({ sessionStatus: "authenticated" });
  mockLockRequest.mockImplementation((_name: string, callback: () => void) => {
    callback();
    return Promise.resolve();
  });
  mockAxiosPost.mockResolvedValue({
    data: {
      success: true,
      data: {
        serverVersion: 6,
        serverTime: "2026-12-07T00:00:00.000Z",
        conflicts: [],
      },
    },
  });
  useSyncStore.getState().reset();
  useTasksStore.setState({ tasks: [baseTask], taskHistory: [] });
  useProfileStore.setState({
    displayName: "Real Name",
    bio: "bio",
    createdAt: 111,
    updatedAt: 222,
  });
  useSessionStore.setState({ createdAt: 333, updatedAt: 444 });
  useSleepScheduleStore.setState({
    settings: {
      wakeTime: "07:00",
      targetSleepDurationMinutes: 500,
      bedTimeOverride: null,
      createdAt: 555,
      updatedAt: 666,
    },
  });
});

describe("useSync session invalidation", () => {
  it("keeps the sync outbox empty when local data is wiped", () => {
    useSyncStore.setState({ lastSyncVersion: 5 });
    const { unmount } = renderHook(() => useSync());

    window.dispatchEvent(new Event(AUTH_SESSION_INVALIDATED_EVENT));

    expect(useTasksStore.getState().tasks).toEqual([]);
    expect(useSyncStore.getState().outbox).toEqual([]);
    unmount();
  });
});
