import { useEffect, useRef } from "react";

import { useAuth } from "@/features/auth/hooks/useAuth";
import { AUTH_SESSION_INVALIDATED_EVENT } from "@/features/auth/services/auth-storage";
import { useTasksStore } from "@/features/tasks/stores/tasks-store";
import { useSubtasksStore } from "@/features/tasks/stores/subtasks-store";
import { useJournalStore } from "@/features/journal/stores/journal-store";
import { useCalendarStore } from "@/features/calendar/stores/calendar-store";
import { useSleepScheduleStore } from "@/features/sleep-schedule/stores/sleep-schedule-store";
import { setBrainDumpState } from "@/features/brain-dump/stores/brain-dump-store";
import { useSessionStore } from "@/features/countdown-timer/stores/session-store";
import { useSessionHistoryStore } from "@/features/countdown-timer/stores/session-history-store";
import { useProfileStore } from "@/features/profile/stores/profile-store";
import { useMusicPlayerStore } from "@/features/music-player/stores/store";
import {
  requestSyncNow,
  startSyncCoordinator,
} from "@/features/sync/services/sync-coordinator";
import { getSyncState } from "@/features/sync/stores/sync-store";

const PULL_INTERVAL_MS = 5 * 60 * 1000;

const wipeSyncedData = () => {
  getSyncState().reset();
  useTasksStore.setState({ tasks: [], taskHistory: [] });
  useSubtasksStore.getState().setSubtasks([]);
  useJournalStore.setState({ entries: [], notes: [] });
  useCalendarStore.setState({
    recurrenceSeries: [],
    recurrenceRuleSegments: [],
    scheduledOccurrences: [],
    pendingSleepEventMigration: [],
    weekStartsOn: 0,
  });
  useSleepScheduleStore.setState({
    settings: {
      wakeTime: null,
      targetSleepDurationMinutes: 480,
      bedTimeOverride: null,
    },
    actualRecords: [],
    recoveryEntries: [],
  });
  setBrainDumpState({ thoughts: [] });
  useSessionStore.setState({
    focusDuration: 25,
    shortBreakDuration: 5,
    longBreakDuration: 15,
    sessionCountLimit: 4,
    attributeSessionOverrun: true,
    timerMode: "pomodoro",
    adaptiveBreakRatio: 1 / 3,
    currentSessionType: "Focus",
    previousSessionType: null,
    currentSessionCount: 0,
    totalSessionsCompleted: 0,
  });
  useSessionHistoryStore.getState().clearSessions();
  useProfileStore.getState().updateProfile("Focus User", "");
  useMusicPlayerStore.getState().setSongs([]);
};

/**
 * Starts the sync coordinator while authenticated, pulls on focus and on a
 * five minute interval, and wipes synced local data on sign out.
 */
const useSync = () => {
  const { sessionStatus } = useAuth();
  const previousStatus = useRef(sessionStatus);

  useEffect(() => {
    // React runs cleanup before re-running, so rapid status toggles do not
    // overlap starts and stops.
    const wasAuthenticated = previousStatus.current === "authenticated";
    previousStatus.current = sessionStatus;

    if (sessionStatus !== "authenticated") {
      if (sessionStatus === "guest" && wasAuthenticated) wipeSyncedData();
      return;
    }

    const stop = startSyncCoordinator();

    const handleFocus = () => requestSyncNow();
    const handleVisibility = () => {
      if (document.visibilityState === "visible") requestSyncNow();
    };
    const handleInvalidated = () => {
      wipeSyncedData();
      stop();
    };

    window.addEventListener("focus", handleFocus);
    document.addEventListener("visibilitychange", handleVisibility);
    window.addEventListener(AUTH_SESSION_INVALIDATED_EVENT, handleInvalidated);
    const interval = setInterval(handleFocus, PULL_INTERVAL_MS);

    return () => {
      window.removeEventListener("focus", handleFocus);
      document.removeEventListener("visibilitychange", handleVisibility);
      window.removeEventListener(
        AUTH_SESSION_INVALIDATED_EVENT,
        handleInvalidated,
      );
      clearInterval(interval);
      stop();
    };
  }, [sessionStatus]);
};

export default useSync;
