import type { CountdownSession } from "@/features/countdown-timer/types/session";
import {
  createTimerSettingsSlice,
  type TimerSettingsSlice,
} from "@elixer-focus/shared/timer";
import { createPersistOptions, persist } from "@/stores/persist-config";
import { create } from "zustand";

export const DEFAULT_IDLE_REMINDER_DELAY = 15;

export const isValidIdleReminderDelay = (delay: number) =>
  Number.isInteger(delay) && delay >= 5 && delay <= 60 && delay % 5 === 0;

const migrateSessionStore = (
  state: unknown,
  _version: number,
): SessionStore => {
  const persistedState = state as Partial<SessionStore>;
  if (persistedState.timerMode == null) {
    persistedState.timerMode = "pomodoro";
  }
  if (persistedState.adaptiveBreakRatio == null) {
    persistedState.adaptiveBreakRatio = 1 / 3;
  }
  if (persistedState.idleReminderDelay == null) {
    persistedState.idleReminderDelay = DEFAULT_IDLE_REMINDER_DELAY;
  }
  const now = Date.now();
  persistedState.createdAt ??= now;
  persistedState.updatedAt ??= now;
  return persistedState as SessionStore;
};

type SessionState = {
  currentSessionType: CountdownSession;
  previousSessionType: CountdownSession | null;
  currentSessionCount: number;
  totalSessionsCompleted: number;
  idleReminderDelay: number;
};

type SessionActions = {
  setCurrentSessionType: (type: CountdownSession) => void;
  setPreviousSessionType: (type: CountdownSession) => void;
  incrementCurrentSessionCount: () => void;
  resetCurrentSessionCount: () => void;
  setTotalSessionsCompleted: (count: number) => void;
  setIdleReminderDelay: (delay: number) => void;
};

type SessionStore = TimerSettingsSlice & SessionState & SessionActions;

export const useSessionStore = create<SessionStore>()(
  persist(
    (set, get, api) => ({
      ...createTimerSettingsSlice<SessionStore>()(set, get, api),
      currentSessionType: "Focus",
      previousSessionType: null,
      currentSessionCount: 0,
      totalSessionsCompleted: 0,
      idleReminderDelay: DEFAULT_IDLE_REMINDER_DELAY,

      setCurrentSessionType: (type) => set({ currentSessionType: type }),

      setPreviousSessionType: (type) => set({ previousSessionType: type }),

      incrementCurrentSessionCount: () =>
        set((state) => ({
          currentSessionCount: state.currentSessionCount + 1,
        })),

      resetCurrentSessionCount: () => set({ currentSessionCount: 0 }),

      setTotalSessionsCompleted: (count) =>
        set({ totalSessionsCompleted: count }),

      setIdleReminderDelay: (delay) => set({ idleReminderDelay: delay }),
    }),
    createPersistOptions<SessionStore>({
      name: "session-storage",
      version: 5,
      migrate: migrateSessionStore,
    }),
  ),
);

// States

export const useFocusDuration = () =>
  useSessionStore((state) => state.focusDuration);

export const useShortBreakDuration = () =>
  useSessionStore((state) => state.shortBreakDuration);

export const useLongBreakDuration = () =>
  useSessionStore((state) => state.longBreakDuration);

export const useSessionCountLimit = () =>
  useSessionStore((state) => state.sessionCountLimit);

export const useCurrentSessionType = () =>
  useSessionStore((state) => state.currentSessionType);

export const usePreviousSessionType = () =>
  useSessionStore((state) => state.previousSessionType);

export const useCurrentSessionCount = () =>
  useSessionStore((state) => state.currentSessionCount);

export const useResetCurrentSessionCount = () =>
  useSessionStore((state) => state.resetCurrentSessionCount);

export const useTotalSessionsCompleted = () =>
  useSessionStore((state) => state.totalSessionsCompleted);

export const useAttributeSessionOverrun = () =>
  useSessionStore((state) => state.attributeSessionOverrun);

// Actions

export const useSetFocusDuration = () =>
  useSessionStore((state) => state.setFocusDuration);

export const useSetShortBreakDuration = () =>
  useSessionStore((state) => state.setShortBreakDuration);

export const useSetLongBreakDuration = () =>
  useSessionStore((state) => state.setLongBreakDuration);

export const useSetSessionCountLimit = () =>
  useSessionStore((state) => state.setSessionCountLimit);

export const useSetCurrentSessionType = () =>
  useSessionStore((state) => state.setCurrentSessionType);

export const useSetPreviousSessionType = () =>
  useSessionStore((state) => state.setPreviousSessionType);

export const useIncrementCurrentSessionCount = () =>
  useSessionStore((state) => state.incrementCurrentSessionCount);

export const useSetTotalSessionsCompleted = () =>
  useSessionStore((state) => state.setTotalSessionsCompleted);

export const useSetAttributeSessionOverrun = () =>
  useSessionStore((state) => state.setAttributeSessionOverrun);

export const useTimerMode = () => useSessionStore((state) => state.timerMode);

export const useAdaptiveBreakRatio = () =>
  useSessionStore((state) => state.adaptiveBreakRatio);

export const useIdleReminderDelay = () =>
  useSessionStore((state) => state.idleReminderDelay);

export const useSetTimerMode = () =>
  useSessionStore((state) => state.setTimerMode);

export const useSetAdaptiveBreakRatio = () =>
  useSessionStore((state) => state.setAdaptiveBreakRatio);

export const useSetIdleReminderDelay = () =>
  useSessionStore((state) => state.setIdleReminderDelay);
