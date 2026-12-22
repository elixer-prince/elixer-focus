import {
  useSessionHistoryStore,
  useTrackedIntervals,
} from "@/features/countdown-timer/stores/session-history-store";
import { useCountdownTimerStore } from "@/features/countdown-timer/stores/countdown-store";
import {
  dispatchTimerCommandWithResult,
  subscribeToIdleReminder,
} from "@/features/countdown-timer/services/timer-coordinator";
import { useTimerCoordinatorStatus } from "@/features/countdown-timer/hooks/useTimerCoordinator";
import useNotification from "@/features/countdown-timer/hooks/useNotification";
import { useCallback, useEffect, useRef, useState } from "react";
import { useErrorToast } from "@/hooks/useErrorToast";
import usePageTitle from "@/hooks/usePageTitle";

const useIdleReminder = () => {
  const coordinator = useTimerCoordinatorStatus();
  const trackedIntervals = useTrackedIntervals();
  const timerRunning = useCountdownTimerStore((state) => state.timerRunning);
  const timerPaused = useCountdownTimerStore((state) => state.timerPaused);
  const stopwatchStatus = useCountdownTimerStore(
    (state) => state.stopwatchState.status,
  );
  const [tabId] = useState(() => crypto.randomUUID());
  const notification = useNotification();
  const { sendIdleReminderNotification } = notification;
  const { showError } = useErrorToast();
  const {
    clearIdlePageTitle,
    clearTimerPageTitle,
    displayIdleTimeInPageTitle,
  } = usePageTitle();
  const showErrorRef = useRef(showError);
  const progressWriteErrorsRef = useRef(new Set<string>());
  showErrorRef.current = showError;
  const showProgressWriteError = useCallback(
    (intervalId: string, error: unknown) => {
      if (progressWriteErrorsRef.current.has(intervalId)) return;
      progressWriteErrorsRef.current.add(intervalId);
      showErrorRef.current(error, {
        title: "Could not save idle reminder progress",
      });
    },
    [],
  );
  const openIdleInterval = trackedIntervals.find(
    (interval) => interval.kind === "idle" && interval.endedAt === null,
  );
  const openIdleIntervalId = openIdleInterval?.id ?? null;
  const canReport =
    openIdleIntervalId !== null &&
    !(timerRunning && !timerPaused) &&
    stopwatchStatus !== "running";
  const runtimeStateRef = useRef({
    intervalId: openIdleIntervalId,
    canReport,
    interval: openIdleInterval,
  });
  runtimeStateRef.current = {
    intervalId: openIdleIntervalId,
    canReport,
    interval: openIdleInterval,
  };

  useEffect(
    () =>
      subscribeToIdleReminder((event) => {
        if (
          event.targetTabId === tabId &&
          event.attemptNotification &&
          document.visibilityState !== "visible"
        ) {
          void sendIdleReminderNotification();
        }
      }),
    [sendIdleReminderNotification, tabId],
  );

  useEffect(() => {
    if (timerRunning && !timerPaused) {
      clearIdlePageTitle();
      return;
    }

    clearTimerPageTitle();
    if (!openIdleInterval) {
      clearIdlePageTitle();
      return;
    }

    const updateTitle = () =>
      displayIdleTimeInPageTitle(
        Math.max(
          0,
          Math.floor((Date.now() - openIdleInterval.startedAt) / 1_000),
        ),
      );
    updateTitle();
    const titleIntervalId = window.setInterval(updateTitle, 1_000);

    return () => {
      window.clearInterval(titleIntervalId);
      clearIdlePageTitle();
    };
  }, [
    clearIdlePageTitle,
    clearTimerPageTitle,
    displayIdleTimeInPageTitle,
    openIdleInterval,
    timerPaused,
    timerRunning,
  ]);

  useEffect(() => {
    if (!coordinator.ready) return;

    let lastIntervalId: string | null = null;
    let lastReportedAt: number | null = null;
    let wasVisible = document.visibilityState === "visible";
    let reportPending = false;

    const resetAccounting = () => {
      lastIntervalId = null;
      lastReportedAt = null;
    };

    const reportThrough = (toAt: number, isHidden: boolean) => {
      const current = runtimeStateRef.current;
      if (!current.canReport || !current.intervalId || !current.interval) {
        return;
      }

      const progress =
        useSessionHistoryStore.getState().idleReminderProgress[
          current.intervalId
        ];
      if (current.intervalId !== lastIntervalId || lastReportedAt === null) {
        lastIntervalId = current.intervalId;
        lastReportedAt =
          progress?.accountedThrough ?? current.interval.startedAt;
      }

      const fromAt = Math.max(
        lastReportedAt,
        progress?.accountedThrough ?? current.interval.startedAt,
      );
      if (toAt <= fromAt || reportPending) return;

      reportPending = true;
      void dispatchTimerCommandWithResult({
        type: "report-idle-reminder-time",
        intervalId: current.intervalId,
        tabId,
        fromAt,
        toAt,
        isHidden,
      })
        .then(() => {
          if (runtimeStateRef.current.intervalId === current.intervalId) {
            lastReportedAt = toAt;
          }
        })
        .catch((error: unknown) => {
          showProgressWriteError(current.intervalId!, error);
        })
        .finally(() => {
          reportPending = false;
        });
    };

    const tick = () => {
      const current = runtimeStateRef.current;
      if (!current.canReport || !current.intervalId || !current.interval) {
        resetAccounting();
        return;
      }

      reportThrough(Date.now(), document.visibilityState !== "visible");
    };

    const handleVisibilityChange = () => {
      const isVisible = document.visibilityState === "visible";
      if (wasVisible && !isVisible) {
        const current = runtimeStateRef.current;
        reportThrough(Date.now(), true);
        if (current.canReport && current.intervalId) {
          void dispatchTimerCommandWithResult({
            type: "attempt-idle-reminder-notification",
            intervalId: current.intervalId,
            tabId,
          }).catch((error: unknown) => {
            showProgressWriteError(current.intervalId!, error);
          });
        }
      }
      wasVisible = isVisible;

      if (isVisible) tick();
    };

    document.addEventListener("visibilitychange", handleVisibilityChange);
    tick();
    const intervalId = window.setInterval(tick, 1_000);

    return () => {
      reportThrough(Date.now(), document.visibilityState !== "visible");
      window.clearInterval(intervalId);
      document.removeEventListener("visibilitychange", handleVisibilityChange);
    };
  }, [coordinator.ready, showProgressWriteError, tabId]);

  return {
    notificationPermission: notification.notificationPermission,
    notificationFailed: notification.notificationFailed,
    clearNotificationFailed: notification.clearNotificationFailed,
    requestNotificationPermission: notification.requestNotificationPermission,
  };
};

export default useIdleReminder;
