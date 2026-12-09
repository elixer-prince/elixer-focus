import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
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

const mockTimerCoordinatorStatus = vi.hoisted(() =>
  vi.fn(() => ({ ready: true, supported: true, isCoordinator: true })),
);
vi.mock("@/features/countdown-timer/hooks/useTimerCoordinator", () => ({
  useTimerCoordinatorStatus: mockTimerCoordinatorStatus,
}));

import useSync from "@/features/sync/hooks/useSync";
import { AUTH_SESSION_INVALIDATED_EVENT } from "@/features/auth/services/auth-storage";
import { useSyncStore } from "@/features/sync/stores/sync-store";
import { useTasksStore } from "@/features/tasks/stores/tasks-store";
import { useProfileStore } from "@/features/profile/stores/profile-store";
import { useCountdownTimerStore } from "@/features/countdown-timer/stores/countdown-store";
import { useSessionStore } from "@/features/countdown-timer/stores/session-store";
import { useSessionHistoryStore } from "@/features/countdown-timer/stores/session-history-store";
import { useSleepScheduleStore } from "@/features/sleep-schedule/stores/sleep-schedule-store";
import { DEFAULT_THEME, useThemeStore } from "@/stores/theme";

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
});

afterEach(() => {
  vi.useRealTimers();
});

describe("useSync", () => {
  it("preserves local data for guests so guest work is never wiped", () => {
    vi.useFakeTimers();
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

    const { unmount } = renderHook(() => useSync());
    vi.advanceTimersByTime(10_000);

    expect(useTasksStore.getState().tasks).toEqual([baseTask]);
    expect(useSyncStore.getState().outbox).toHaveLength(1);
    expect(mockStartSyncCoordinator).not.toHaveBeenCalled();
    expect(mockRequestSyncNow).not.toHaveBeenCalled();
    unmount();
  });

  it("waits for timer recovery before starting first sign in migration", () => {
    mockTimerCoordinatorStatus.mockReturnValue({
      ready: false,
      supported: true,
      isCoordinator: false,
    });
    mockUseAuth.mockReturnValue({ sessionStatus: "authenticated" });

    const { rerender, unmount } = renderHook(() => useSync());

    expect(mockStartSyncCoordinator).not.toHaveBeenCalled();

    mockTimerCoordinatorStatus.mockReturnValue({
      ready: true,
      supported: true,
      isCoordinator: true,
    });
    rerender();

    expect(mockStartSyncCoordinator).toHaveBeenCalledTimes(1);
    unmount();
  });

  it("AC-12: wipes synced local data on sign out (authenticated to guest)", () => {
    vi.useFakeTimers();
    useTasksStore.setState({ tasks: [baseTask], taskHistory: [] });
    useThemeStore.setState({
      currentTheme: "forest",
      createdAt: 10,
      updatedAt: 20,
      themeSyncInitialized: true,
      themeSyncRequestStarted: true,
      themeSyncRequestInFlight: true,
      themeSelectionChangedDuringSync: true,
      themeSyncNeedsPush: true,
    });
    useSessionStore.setState({
      currentSessionType: "Short Break",
      currentSessionCount: 3,
    });
    useSyncStore.getState().enqueue([
      {
        clientId: "a",
        feature: "tasks",
        op: "upsert",
        entity: { id: "1" },
        queuedAt: 1,
      },
    ]);
    useCountdownTimerStore.setState({
      timerRunning: true,
      timerPaused: false,
      activeTimerSnapshot: {
        status: "running",
        currentSessionType: "Focus",
        currentSessionCount: 1,
        sessionDurationSeconds: 1_500,
        sessionProgressSeconds: 300,
        segmentStartedAt: "2026-12-06T00:00:00.000Z",
        endsAt: "2026-12-06T00:20:00.000Z",
        pausedRemainingSeconds: null,
        timerRunId: "15151515-1515-4151-8151-151515151515",
        activeRunDurationSeconds: 1_500,
        adaptiveBreakOverrideSeconds: null,
        transitionId: "16161616-1616-4161-8161-161616161616",
        createdAt: "2026-12-06T00:00:00.000Z",
        updatedAt: "2026-12-06T00:00:00.000Z",
      },
    });
    mockUseAuth.mockReturnValue({ sessionStatus: "authenticated" });
    const { rerender } = renderHook(() => useSync());

    mockUseAuth.mockReturnValue({ sessionStatus: "guest" });
    rerender();
    vi.advanceTimersByTime(10_000);

    expect(useTasksStore.getState().tasks).toEqual([]);
    expect(useSyncStore.getState().outbox).toEqual([]);
    expect(useSyncStore.getState().lastSyncVersion).toBe(0);
    expect(useCountdownTimerStore.getState().activeTimerSnapshot).toBeNull();
    expect(useThemeStore.getState()).toMatchObject({
      currentTheme: DEFAULT_THEME,
      createdAt: 0,
      updatedAt: 0,
      themeSyncInitialized: false,
      themeSyncRequestStarted: false,
      themeSyncRequestInFlight: false,
      themeSelectionChangedDuringSync: false,
      themeSyncNeedsPush: false,
    });
    expect(useCountdownTimerStore.getState().timerRunning).toBe(true);
    expect(useSessionStore.getState()).toMatchObject({
      currentSessionType: "Short Break",
      currentSessionCount: 3,
    });
    expect(mockRequestSyncNow).not.toHaveBeenCalled();
  });

  it("clears session history and tracked intervals on sign out so account data cannot leak", () => {
    const now = Date.now();
    const session = {
      id: "session-1",
      sessionType: "Focus" as const,
      durationInSeconds: 1500,
      completedAt: now - 60_000,
      createdAt: now - 60_000,
      updatedAt: now - 60_000,
    };
    useSessionHistoryStore.setState({
      sessions: [session],
      lastCompletedSession: session,
      trackedIntervals: [
        {
          id: "closed-idle",
          kind: "idle",
          startedAt: now - 120_000,
          endedAt: now - 60_000,
          sessionId: null,
          userId: null,
          createdAt: now - 120_000,
          updatedAt: now - 60_000,
        },
        {
          id: "open-overrun",
          kind: "overrun",
          startedAt: now - 30_000,
          endedAt: null,
          sessionId: "session-1",
          userId: null,
          createdAt: now - 30_000,
          updatedAt: now - 30_000,
        },
      ],
      reflectionDraft: "draft",
    });
    mockUseAuth.mockReturnValue({ sessionStatus: "authenticated" });
    const { rerender } = renderHook(() => useSync());

    const wipeStart = Date.now();
    mockUseAuth.mockReturnValue({ sessionStatus: "guest" });
    rerender();

    const history = useSessionHistoryStore.getState();
    expect(history.sessions).toEqual([]);
    expect(history.lastCompletedSession).toBeNull();
    expect(history.reflectionDraft).toBe("");
    expect(history.trackedIntervals.map((i) => i.id)).not.toContain(
      "closed-idle",
    );
    expect(history.trackedIntervals.map((i) => i.id)).not.toContain(
      "open-overrun",
    );
    for (const interval of history.trackedIntervals) {
      expect(interval.kind).toBe("idle");
      expect(interval.startedAt).toBeGreaterThanOrEqual(wipeStart);
    }
  });

  it("stamps wiped singleton stores with epoch timestamps so server data wins last write wins", () => {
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
    mockUseAuth.mockReturnValue({ sessionStatus: "authenticated" });
    const { rerender } = renderHook(() => useSync());

    mockUseAuth.mockReturnValue({ sessionStatus: "guest" });
    rerender();

    expect(useProfileStore.getState().updatedAt).toBe(0);
    expect(useProfileStore.getState().createdAt).toBe(0);
    expect(useSessionStore.getState().updatedAt).toBe(0);
    expect(useSessionStore.getState().createdAt).toBe(0);
    expect(useSleepScheduleStore.getState().settings.updatedAt).toBe(0);
    expect(useSleepScheduleStore.getState().settings.createdAt).toBe(0);
  });

  it("AC-4: starts the coordinator and pulls on window focus while authenticated", () => {
    mockUseAuth.mockReturnValue({ sessionStatus: "authenticated" });

    renderHook(() => useSync());

    expect(mockStartSyncCoordinator).toHaveBeenCalledTimes(1);

    window.dispatchEvent(new Event("focus"));

    expect(mockRequestSyncNow).toHaveBeenCalledTimes(1);
  });

  it("AC-4: polls every 10 seconds while authenticated", () => {
    vi.useFakeTimers();
    mockUseAuth.mockReturnValue({ sessionStatus: "authenticated" });

    const { unmount } = renderHook(() => useSync());

    vi.advanceTimersByTime(9_999);
    expect(mockRequestSyncNow).not.toHaveBeenCalled();

    vi.advanceTimersByTime(1);
    expect(mockRequestSyncNow).toHaveBeenCalledTimes(1);
    unmount();
  });

  it("AC-4: clears periodic sync on unmount", () => {
    vi.useFakeTimers();
    mockUseAuth.mockReturnValue({ sessionStatus: "authenticated" });

    const { unmount } = renderHook(() => useSync());
    unmount();
    vi.advanceTimersByTime(10_000);

    expect(mockRequestSyncNow).not.toHaveBeenCalled();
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
