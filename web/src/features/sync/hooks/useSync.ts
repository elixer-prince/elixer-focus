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
import { useCountdownTimerStore } from "@/features/countdown-timer/stores/countdown-store";
import { useTimerCoordinatorStatus } from "@/features/countdown-timer/hooks/useTimerCoordinator";
import {
  DEFAULT_PROFILE_NAME,
  useProfileStore,
} from "@/features/profile/stores/profile-store";
import { useMusicPlayerStore } from "@/features/music-player/stores/store";
import { useBackgroundStore } from "@/features/backgrounds/stores/background-store";
import { cancelBackgroundUpload } from "@/features/backgrounds/services/background-upload";
import {
  requestSyncNow,
  startSyncCoordinator,
} from "@/features/sync/services/sync-coordinator";
import { getSyncState } from "@/features/sync/stores/sync-store";
import { DEFAULT_THEME, useThemeStore } from "@/stores/theme";
import { getFromLocalStorage } from "@/utils/storage";

const PULL_INTERVAL_MS = 10 * 1000;

// Singleton adapters always emit one entity, so wiped defaults would upload
// on the next migration sync and win last write wins against real account
// data. Epoch timestamps make wiped singletons lose every comparison while
// still inserting cleanly when the server has no row yet. createdAt is not
// compared during conflict resolution, so its epoch value is a sentinel: on
// first insert the server stores it as created_at, and it stays there.
const WIPE_TIMESTAMP = 0;

const wipeSyncedData = () => {
  cancelBackgroundUpload();
  useBackgroundStore.getState().reset();
  const { currentSessionType, currentSessionCount } =
    useSessionStore.getState();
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
      createdAt: WIPE_TIMESTAMP,
      updatedAt: WIPE_TIMESTAMP,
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
    currentSessionType,
    previousSessionType: null,
    currentSessionCount,
    totalSessionsCompleted: 0,
    createdAt: WIPE_TIMESTAMP,
    updatedAt: WIPE_TIMESTAMP,
  });
  useSessionHistoryStore.setState({
    sessions: [],
    lastCompletedSession: null,
    trackedIntervals: [],
    reflectionDraft: "",
  });
  useCountdownTimerStore.setState({ activeTimerSnapshot: null });
  const now = Date.now();
  const timerEndTime = getFromLocalStorage<number>("timerEndTime");
  useSessionHistoryStore
    .getState()
    .initializeTracking(
      now,
      timerEndTime !== null && timerEndTime > now,
      useSessionStore.getState().attributeSessionOverrun,
    );
  // setState, not updateProfile: the action stamps updatedAt with Date.now(),
  // which would win last write wins against the real account on re-login.
  useProfileStore.setState({
    displayName: DEFAULT_PROFILE_NAME,
    bio: "",
    createdAt: WIPE_TIMESTAMP,
    updatedAt: WIPE_TIMESTAMP,
  });
  useMusicPlayerStore.getState().setSongs([]);
  useThemeStore.setState({
    currentTheme: DEFAULT_THEME,
    createdAt: WIPE_TIMESTAMP,
    updatedAt: WIPE_TIMESTAMP,
    themeSyncInitialized: false,
    themeSyncRequestStarted: false,
    themeSyncRequestInFlight: false,
    themeSelectionChangedDuringSync: false,
    themeSyncNeedsPush: false,
  });
};

/**
 * Starts the sync coordinator while authenticated, pulls on focus and on a
 * 10 second interval, and wipes synced local data on sign out.
 */
const useSync = () => {
  const { sessionStatus } = useAuth();
  const timerCoordinator = useTimerCoordinatorStatus();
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

    if (!timerCoordinator.ready) return;

    const stop = startSyncCoordinator();

    const handleFocus = () => requestSyncNow();
    const handleVisibility = () => {
      if (document.visibilityState === "visible") requestSyncNow();
    };
    const handleInvalidated = () => {
      stop();
      wipeSyncedData();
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
  }, [sessionStatus, timerCoordinator.ready]);
};

export default useSync;
