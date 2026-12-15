import { act, cleanup, renderHook } from "@testing-library/react";
import {
  dispatchTimerCommandWithResult,
  startTimerCoordinator,
} from "@/features/countdown-timer/services/timer-coordinator";
import {
  createIdleStopwatchState,
  useCountdownTimerStore,
} from "@/features/countdown-timer/stores/countdown-store";
import { useSessionHistoryStore } from "@/features/countdown-timer/stores/session-history-store";
import { useSessionStore } from "@/features/countdown-timer/stores/session-store";
import { useSleepScheduleStore } from "@/features/sleep-schedule/stores/sleep-schedule-store";
import useIdleReminder from "@/features/countdown-timer/hooks/useIdleReminder";
import { vi } from "vitest";

type FakeNotification = {
  title: string;
  options: NotificationOptions;
  onshow: ((event: Event) => void) | null;
  onclick: ((event: Event) => void) | null;
  closed: boolean;
  close: () => void;
};

const notifications: FakeNotification[] = [];

class NotificationStub implements FakeNotification {
  static permission: NotificationPermission = "granted";
  title: string;
  options: NotificationOptions;
  onshow: ((event: Event) => void) | null = null;
  onclick: ((event: Event) => void) | null = null;
  closed = false;

  constructor(title: string, options: NotificationOptions) {
    this.title = title;
    this.options = options;
    notifications.push(this);
  }

  close() {
    this.closed = true;
  }
}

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
      distractionLogs: [],
    });
    useSleepScheduleStore.setState({
      settings: {
        wakeTime: null,
        targetSleepDurationMinutes: 480,
        bedTimeOverride: null,
      },
    });
    notifications.length = 0;
    NotificationStub.permission = "granted";
    vi.stubGlobal("Notification", NotificationStub);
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

  it("counts hidden awake time and makes one generic notification attempt", async () => {
    setVisibility("hidden");
    const intervalId = startCoordinatorAndIdleInterval();
    const { result } = renderHook(() => useIdleReminder());

    await act(async () => {
      await vi.advanceTimersByTimeAsync(5 * 60_000);
    });

    expect(
      useSessionHistoryStore.getState().idleReminderProgress[intervalId],
    ).toMatchObject({
      accumulatedAwakeMilliseconds: 5 * 60_000,
      reminded: true,
      acknowledged: false,
      notificationAttempted: true,
    });
    expect(notifications).toHaveLength(1);
    expect(notifications[0]).toMatchObject({
      title: "Elixer Focus idle reminder",
      options: {
        body: "You have an open idle interval. Return when you are ready to focus.",
        tag: "idle-reminder",
      },
    });
    expect(result.current.notificationPermission).toBe("granted");

    act(() => notifications[0]?.onshow?.(new Event("show")));
    expect(result.current.notificationFailed).toBe(false);
  });

  it("attempts a notification once when a visible due reminder becomes hidden", async () => {
    const intervalId = startCoordinatorAndIdleInterval();
    renderHook(() => useIdleReminder());

    await act(async () => {
      await vi.advanceTimersByTimeAsync(5 * 60_000);
    });

    expect(
      useSessionHistoryStore.getState().idleReminderProgress[intervalId],
    ).toMatchObject({
      accumulatedAwakeMilliseconds: 5 * 60_000,
      reminded: true,
      notificationAttempted: false,
    });
    expect(notifications).toHaveLength(0);

    setVisibility("hidden");
    await act(async () => {
      document.dispatchEvent(new Event("visibilitychange"));
      await Promise.resolve();
    });

    expect(
      useSessionHistoryStore.getState().idleReminderProgress[intervalId],
    ).toMatchObject({ reminded: true, notificationAttempted: true });
    expect(notifications).toHaveLength(1);

    await act(async () => {
      await vi.advanceTimersByTimeAsync(10_000);
    });
    expect(notifications).toHaveLength(1);
    await dispatchTimerCommandWithResult({
      type: "dismiss-idle-reminder",
      intervalId,
    });
    expect(
      useSessionHistoryStore.getState().idleReminderProgress[intervalId],
    ).toMatchObject({ acknowledged: true });
  });
});
