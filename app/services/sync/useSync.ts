import { useEffect, useState } from "react";
import { AppState, AppStateStatus } from "react-native";

import { tasksStore } from "../shared-stores";
import { subtasksStore } from "../shared-stores";
import { timerSettingsStore } from "../shared-stores";
import { getSyncState } from "./sync-store";
import { requestSyncNow, startSyncCoordinator } from "./sync-coordinator";
import { onUnauthorized } from "./unauthorized-channel";

const PULL_INTERVAL_MS = 5 * 60 * 1000;

export const wipeSyncedData = () => {
  getSyncState().reset();
  tasksStore.setState({ tasks: [], taskHistory: [] });
  subtasksStore.getState().setSubtasks([]);
  timerSettingsStore.setState({
    focusDuration: 25,
    shortBreakDuration: 5,
    longBreakDuration: 15,
    sessionCountLimit: 4,
    attributeSessionOverrun: true,
    timerMode: "pomodoro",
    adaptiveBreakRatio: 1 / 3,
  });
};

type SessionStatus = "authenticated" | "guest" | "loading";

let currentSessionStatus: SessionStatus = "loading";
const sessionStatusListeners = new Set<(status: SessionStatus) => void>();

export const setSessionStatus = (status: SessionStatus) => {
  currentSessionStatus = status;
  sessionStatusListeners.forEach((listener) => listener(status));
};

export const getSessionStatus = (): SessionStatus => currentSessionStatus;

export const subscribeToSessionStatus = (
  listener: (status: SessionStatus) => void,
) => {
  sessionStatusListeners.add(listener);
  return () => sessionStatusListeners.delete(listener);
};

/**
 * Starts the sync coordinator while authenticated, pulls on foreground and on a
 * five minute interval, and wipes synced local data on sign out.
 */
export const useSync = () => {
  const [sessionStatus, setSessionStatusState] = useState(getSessionStatus());

  useEffect(() => {
    const unsubscribe = subscribeToSessionStatus(setSessionStatusState);
    return () => {
      unsubscribe();
    };
  }, []);

  useEffect(() => {
    if (sessionStatus !== "authenticated") {
      if (sessionStatus === "guest") wipeSyncedData();
      return;
    }

    const stop = startSyncCoordinator();

    let interval: ReturnType<typeof setInterval> | null = null;
    let isMounted = true;

    const handleAppStateChange = (nextAppState: AppStateStatus) => {
      if (!isMounted) return;
      if (nextAppState === "active") {
        requestSyncNow();
      }
    };

    const subscription = AppState.addEventListener(
      "change",
      handleAppStateChange,
    );

    const startInterval = () => {
      interval = setInterval(() => {
        if (isMounted) requestSyncNow();
      }, PULL_INTERVAL_MS);
    };

    const handleUnauthorized = () => {
      if (!isMounted) return;
      wipeSyncedData();
      stop();
    };

    const unsubscribeUnauthorized = onUnauthorized(handleUnauthorized);

    startInterval();

    return () => {
      isMounted = false;
      subscription.remove();
      unsubscribeUnauthorized();
      if (interval) clearInterval(interval);
      stop();
    };
  }, [sessionStatus]);
};
