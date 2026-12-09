import { convertMinutesToSeconds } from "@/utils/conversion";
import type {
  ActiveTimerSnapshot,
  StopwatchState,
} from "@/features/countdown-timer/types/active-timer";
import {
  createPersistOptions,
  persist,
  simpleMigrate,
} from "@/stores/persist-config";
import { create } from "zustand";

export type { StopwatchState } from "@/features/countdown-timer/types/active-timer";

export const createIdleStopwatchState = (): StopwatchState => ({
  status: "idle",
  elapsedMilliseconds: 0,
  segmentStartedAt: null,
  resumeOnModeReturn: false,
  resumeCountdownOnReturn: false,
});

type CountdownTimerState = {
  timerRunning: boolean;
  timerPaused: boolean;
  remainingTimeInSeconds: number;
  startTimeInMinutes: number;
  sessionProgressInSeconds: number;
  timerRunId: string | null;
  activeRunDurationInSeconds: number | null;
  adaptiveBreakOverride: number | null;
  activeTimerSnapshot: ActiveTimerSnapshot | null;
  stopwatchState: StopwatchState;
};

type CountdownTimerActions = {
  setTimerRunning: (timerRunning: boolean) => void;
  setTimerPaused: (timerPaused: boolean) => void;
  setRemainingTimeInSeconds: (remainingSeconds: number) => void;
  setStartTimeInMinutes: (startTimeInMinutes: number) => void;
  setSessionProgressInSeconds: (sessionProgressInSeconds: number) => void;
  resetSessionProgressInSeconds: () => void;
  setTimerRun: (id: string, durationInSeconds: number) => void;
  clearTimerRun: () => void;
  setAdaptiveBreakOverride: (seconds: number | null) => void;
  clearAdaptiveBreakOverride: () => void;
  setStopwatchState: (stopwatchState: StopwatchState) => void;
};

type CountdownTimerStore = CountdownTimerState & CountdownTimerActions;

export const useCountdownTimerStore = create<CountdownTimerStore>()(
  persist(
    (set) => ({
      timerRunning: false,
      timerPaused: true,
      remainingTimeInSeconds: convertMinutesToSeconds(25),
      startTimeInMinutes: 25,
      sessionProgressInSeconds: 0,
      timerRunId: null,
      activeRunDurationInSeconds: null,
      adaptiveBreakOverride: null,
      activeTimerSnapshot: null,
      stopwatchState: createIdleStopwatchState(),

      setTimerRunning: (timerRunning: boolean) => set({ timerRunning }),

      setTimerPaused: (timerPaused: boolean) => set({ timerPaused }),

      setRemainingTimeInSeconds: (remainingSeconds: number) =>
        set({ remainingTimeInSeconds: remainingSeconds }),

      setStartTimeInMinutes: (startTimeInMinutes: number) =>
        set({ startTimeInMinutes }),

      setSessionProgressInSeconds: (sessionProgressInSeconds: number) =>
        set({
          sessionProgressInSeconds,
        }),

      resetSessionProgressInSeconds: () => set({ sessionProgressInSeconds: 0 }),

      setTimerRun: (timerRunId, activeRunDurationInSeconds) =>
        set({ timerRunId, activeRunDurationInSeconds }),

      clearTimerRun: () =>
        set({ timerRunId: null, activeRunDurationInSeconds: null }),

      setAdaptiveBreakOverride: (seconds) =>
        set({ adaptiveBreakOverride: seconds }),

      clearAdaptiveBreakOverride: () => set({ adaptiveBreakOverride: null }),

      setStopwatchState: (stopwatchState) => set({ stopwatchState }),
    }),
    createPersistOptions<CountdownTimerStore>({
      name: "countdown-timer-storage",
      version: 6,
      partialize: (state) => ({
        startTimeInMinutes: state.startTimeInMinutes,
        timerRunId: state.timerRunId,
        activeRunDurationInSeconds: state.activeRunDurationInSeconds,
        adaptiveBreakOverride: state.adaptiveBreakOverride,
        activeTimerSnapshot: state.activeTimerSnapshot,
        stopwatchState: state.stopwatchState,
      }),
      migrate: (persistedState, version) => {
        const state = simpleMigrate<CountdownTimerStore>(
          persistedState,
          version,
        );
        return {
          ...state,
          stopwatchState: state.stopwatchState ?? createIdleStopwatchState(),
        };
      },
    }),
  ),
);

/*-------------------------------------
| COUNTDOWN TIMER - STORE EXPORTS
|--------------------------------------
|
*/

// STATES

export const useTimerRunning = () =>
  useCountdownTimerStore((state) => state.timerRunning);

export const useTimerPaused = () =>
  useCountdownTimerStore((state) => state.timerPaused);

export const useRemainingTimeInSeconds = () =>
  useCountdownTimerStore((state) => state.remainingTimeInSeconds);

export const useStartTimeInMinutes = () =>
  useCountdownTimerStore((state) => state.startTimeInMinutes);

export const useSessionProgressInSeconds = () =>
  useCountdownTimerStore((state) => state.sessionProgressInSeconds);

export const useTimerRunId = () =>
  useCountdownTimerStore((state) => state.timerRunId);

export const useActiveRunDurationInSeconds = () =>
  useCountdownTimerStore((state) => state.activeRunDurationInSeconds);

export const useAdaptiveBreakOverride = () =>
  useCountdownTimerStore((state) => state.adaptiveBreakOverride);

export const useActiveTimerSnapshot = () =>
  useCountdownTimerStore((state) => state.activeTimerSnapshot);

export const useStopwatchState = () =>
  useCountdownTimerStore((state) => state.stopwatchState);

// ACTIONS

export const useSetTimerRunning = () =>
  useCountdownTimerStore((state) => state.setTimerRunning);

export const useSetTimerPaused = () =>
  useCountdownTimerStore((state) => state.setTimerPaused);

export const useSetRemainingTimeInSeconds = () =>
  useCountdownTimerStore((state) => state.setRemainingTimeInSeconds);

export const useSetStartTimeInMinutes = () =>
  useCountdownTimerStore((state) => state.setStartTimeInMinutes);

export const useSetSessionProgressInSeconds = () =>
  useCountdownTimerStore((state) => state.setSessionProgressInSeconds);

export const useResetSessionProgressInSeconds = () =>
  useCountdownTimerStore((state) => state.resetSessionProgressInSeconds);

export const useSetTimerRun = () =>
  useCountdownTimerStore((state) => state.setTimerRun);

export const useClearTimerRun = () =>
  useCountdownTimerStore((state) => state.clearTimerRun);

export const useSetAdaptiveBreakOverride = () =>
  useCountdownTimerStore((state) => state.setAdaptiveBreakOverride);

export const useClearAdaptiveBreakOverride = () =>
  useCountdownTimerStore((state) => state.clearAdaptiveBreakOverride);

export const useSetStopwatchState = () =>
  useCountdownTimerStore((state) => state.setStopwatchState);
