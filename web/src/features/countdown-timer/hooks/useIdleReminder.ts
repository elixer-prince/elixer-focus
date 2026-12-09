import {
  useLastCompletedSession,
  useTrackedIntervals,
} from "@/features/countdown-timer/stores/session-history-store";
import { useCountdownTimerStore } from "@/features/countdown-timer/stores/countdown-store";
import {
  dispatchTimerCommand,
  subscribeToIdleReminder,
} from "@/features/countdown-timer/services/timer-coordinator";
import { useTimerCoordinatorStatus } from "@/features/countdown-timer/hooks/useTimerCoordinator";
import toast from "react-hot-toast";
import { useCallback, useEffect, useRef, useState } from "react";

const useIdleReminder = () => {
  const coordinator = useTimerCoordinatorStatus();
  const trackedIntervals = useTrackedIntervals();
  const lastCompletedSession = useLastCompletedSession();
  const timerRunning = useCountdownTimerStore((state) => state.timerRunning);
  const timerPaused = useCountdownTimerStore((state) => state.timerPaused);
  const stopwatchStatus = useCountdownTimerStore(
    (state) => state.stopwatchState.status,
  );
  const [tabId] = useState(() => crypto.randomUUID());
  const pendingReminderRef = useRef<{ intervalId: string } | null>(null);
  const shownReminderIntervalsRef = useRef(new Set<string>());
  const openIdleIntervalId =
    trackedIntervals.find(
      (interval) => interval.kind === "idle" && interval.endedAt === null,
    )?.id ?? null;
  const canReport =
    openIdleIntervalId !== null &&
    lastCompletedSession === null &&
    !(timerRunning && !timerPaused) &&
    stopwatchStatus !== "running";
  const runtimeStateRef = useRef({
    intervalId: openIdleIntervalId,
    canReport,
  });
  runtimeStateRef.current = {
    intervalId: openIdleIntervalId,
    canReport,
  };

  const showReminder = useCallback((intervalId: string) => {
    if (shownReminderIntervalsRef.current.has(intervalId)) return;
    if (document.visibilityState !== "visible") {
      pendingReminderRef.current = { intervalId };
      return;
    }

    shownReminderIntervalsRef.current.add(intervalId);
    pendingReminderRef.current = null;
    toast(
      "You’ve been in the app without a timer for a while. Ready to start one?",
      {
        id: `idle-reminder-${intervalId}`,
      },
    );
  }, []);

  useEffect(
    () =>
      subscribeToIdleReminder((event) => {
        if (event.targetTabId === tabId) showReminder(event.intervalId);
      }),
    [showReminder, tabId],
  );

  useEffect(() => {
    if (!coordinator.ready) return;

    let lastIntervalId: string | null = null;
    let lastReportedAt: number | null = null;
    let wasVisible = document.visibilityState === "visible";

    const resetAccounting = () => {
      lastIntervalId = null;
      lastReportedAt = null;
    };

    const reportThrough = (toAt: number) => {
      const current = runtimeStateRef.current;
      if (
        !current.canReport ||
        !current.intervalId ||
        current.intervalId !== lastIntervalId ||
        lastReportedAt === null ||
        toAt <= lastReportedAt
      ) {
        return;
      }

      dispatchTimerCommand({
        type: "report-idle-reminder-time",
        intervalId: current.intervalId,
        tabId,
        fromAt: lastReportedAt,
        toAt,
      });
      lastReportedAt = toAt;
    };

    const tick = () => {
      const current = runtimeStateRef.current;
      if (
        document.visibilityState !== "visible" ||
        !current.canReport ||
        !current.intervalId
      ) {
        resetAccounting();
        return;
      }

      const now = Date.now();
      if (current.intervalId !== lastIntervalId || lastReportedAt === null) {
        lastIntervalId = current.intervalId;
        lastReportedAt = now;
        return;
      }

      reportThrough(now);
    };

    const handleVisibilityChange = () => {
      const isVisible = document.visibilityState === "visible";
      if (wasVisible && !isVisible) reportThrough(Date.now());
      resetAccounting();
      wasVisible = isVisible;

      if (isVisible) {
        tick();
        const pendingReminder = pendingReminderRef.current;
        if (pendingReminder) showReminder(pendingReminder.intervalId);
      }
    };

    document.addEventListener("visibilitychange", handleVisibilityChange);
    tick();
    const intervalId = window.setInterval(tick, 1_000);

    return () => {
      if (document.visibilityState === "visible") reportThrough(Date.now());
      window.clearInterval(intervalId);
      document.removeEventListener("visibilitychange", handleVisibilityChange);
    };
  }, [coordinator.ready, showReminder, tabId]);
};

export default useIdleReminder;
