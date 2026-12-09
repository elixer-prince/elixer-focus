import { act, cleanup, renderHook } from "@testing-library/react";
import toast from "react-hot-toast";
import { startTimerCoordinator } from "@/features/countdown-timer/services/timer-coordinator";
import {
  createIdleStopwatchState,
  useCountdownTimerStore,
} from "@/features/countdown-timer/stores/countdown-store";
import { useSessionHistoryStore } from "@/features/countdown-timer/stores/session-history-store";
import { useSessionStore } from "@/features/countdown-timer/stores/session-store";
import { useSleepScheduleStore } from "@/features/sleep-schedule/stores/sleep-schedule-store";
import useIdleReminder from "@/features/countdown-timer/hooks/useIdleReminder";
import { vi } from "vitest";

vi.mock("react-hot-toast", () => ({ default: vi.fn() }));

const setVisibility = (visibilityState: DocumentVisibilityState) => {
  Object.defineProperty(document, "visibilityState", {
    configurable: true,
    value: visibilityState,
  });
};

describe("useIdleReminder", () => {
  let stopCoordinator: (() => void) | undefined;
  let visibilityDescriptor: PropertyDescriptor | undefined;
  let locksDescriptor: PropertyDescriptor | undefined;

  beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date(2026, 10, 25, 12));
    localStorage.clear();
    visibilityDescriptor = Object.getOwnPropertyDescriptor(
      document,
      "visibilityState",
    );
    locksDescriptor = Object.getOwnPropertyDescriptor(navigator, "locks");
    setVisibility("visible");
    vi.stubGlobal("BroadcastChannel", undefined);
    Object.defineProperty(navigator, "locks", {
      configurable: true,
      value: undefined,
    });
    useCountdownTimerStore.setState({
      timerRunning: false,
      timerPaused: true,
      stopwatchState: createIdleStopwatchState(),
    });
    useSessionStore.setState({ idleReminderDelay: 5 });
    useSessionHistoryStore.setState({
      sessions: [],
      lastCompletedSession: null,
      trackedIntervals: [],
      reflectionDraft: "",
      idleReminderProgress: {},
    });
    useSleepScheduleStore.setState({
      settings: {
        wakeTime: null,
        targetSleepDurationMinutes: 480,
        bedTimeOverride: null,
      },
    });
    vi.mocked(toast).mockClear();
  });

  afterEach(() => {
    cleanup();
    stopCoordinator?.();
    stopCoordinator = undefined;
    vi.useRealTimers();
    vi.unstubAllGlobals();
    if (visibilityDescriptor) {
      Object.defineProperty(document, "visibilityState", visibilityDescriptor);
    } else {
      Reflect.deleteProperty(document, "visibilityState");
    }
    if (locksDescriptor) {
      Object.defineProperty(navigator, "locks", locksDescriptor);
    } else {
      Reflect.deleteProperty(navigator, "locks");
    }
  });

  const startCoordinatorAndIdleInterval = () => {
    const startedAt = Date.now();
    useSessionHistoryStore
      .getState()
      .startIdleInterval(startedAt, "idle-reminder-hook-test");
    stopCoordinator = startTimerCoordinator();
    return useSessionHistoryStore
      .getState()
      .trackedIntervals.find(
        (interval) => interval.kind === "idle" && interval.endedAt === null,
      )!.id;
  };

  it("counts only visible time after returning from a hidden state", () => {
    setVisibility("hidden");
    const intervalId = startCoordinatorAndIdleInterval();
    renderHook(() => useIdleReminder());

    act(() => vi.advanceTimersByTime(60_000));

    expect(
      useSessionHistoryStore.getState().idleReminderProgress[intervalId],
    ).toBeUndefined();

    const visibleAt = Date.now();
    setVisibility("visible");
    act(() => document.dispatchEvent(new Event("visibilitychange")));
    act(() => vi.advanceTimersByTime(2_000));

    expect(
      useSessionHistoryStore.getState().idleReminderProgress[intervalId],
    ).toMatchObject({
      accumulatedAwakeMilliseconds: 2_000,
      accountedThrough: visibleAt + 2_000,
    });
    expect(toast).not.toHaveBeenCalled();
  });

  it("shows one toast in only the tab that receives its reminder event", () => {
    const intervalId = startCoordinatorAndIdleInterval();
    const firstTab = renderHook(() => useIdleReminder());
    const secondTab = renderHook(() => useIdleReminder());

    act(() => vi.advanceTimersByTime(5 * 60_000));

    expect(
      useSessionHistoryStore.getState().idleReminderProgress[intervalId],
    ).toMatchObject({
      accumulatedAwakeMilliseconds: 5 * 60_000,
      reminded: true,
    });
    expect(toast).toHaveBeenCalledTimes(1);
    expect(toast).toHaveBeenCalledWith(
      "You’ve been in the app without a timer for a while. Ready to start one?",
      { id: `idle-reminder-${intervalId}` },
    );

    act(() => vi.advanceTimersByTime(5_000));

    expect(toast).toHaveBeenCalledTimes(1);
    firstTab.unmount();
    secondTab.unmount();
  });

  it("holds a toast received while hidden until the tab becomes visible", () => {
    setVisibility("hidden");
    const intervalId = startCoordinatorAndIdleInterval();
    renderHook(() => useIdleReminder());
    act(() => vi.advanceTimersByTime(1_000));
    setVisibility("visible");
    act(() => document.dispatchEvent(new Event("visibilitychange")));
    act(() => vi.advanceTimersByTime(299_000));
    vi.setSystemTime(Date.now() + 1_000);

    const progress =
      useSessionHistoryStore.getState().idleReminderProgress[intervalId];
    expect(progress?.accumulatedAwakeMilliseconds).toBe(299_000);

    setVisibility("hidden");
    act(() => document.dispatchEvent(new Event("visibilitychange")));
    expect(
      useSessionHistoryStore.getState().idleReminderProgress[intervalId],
    ).toMatchObject({ reminded: true });
    expect(toast).not.toHaveBeenCalled();

    setVisibility("visible");
    act(() => document.dispatchEvent(new Event("visibilitychange")));

    expect(toast).toHaveBeenCalledTimes(1);
    expect(toast).toHaveBeenCalledWith(
      "You’ve been in the app without a timer for a while. Ready to start one?",
      { id: `idle-reminder-${intervalId}` },
    );
  });
});
