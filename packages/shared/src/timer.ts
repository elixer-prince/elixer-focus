import type { StateCreator } from "zustand";

import { getCurrentTimestamp } from "./utils";

export type TimerMode = "pomodoro" | "adaptive" | "stopwatch";

export type TimerSettings = {
  focusDuration: number;
  shortBreakDuration: number;
  longBreakDuration: number;
  sessionCountLimit: number;
  attributeSessionOverrun: boolean;
  timerMode: TimerMode;
  adaptiveBreakRatio: number;
  createdAt: number;
  updatedAt: number;
};

export type TimerSettingsActions = {
  setFocusDuration: (duration: number) => void;
  setShortBreakDuration: (duration: number) => void;
  setLongBreakDuration: (duration: number) => void;
  setSessionCountLimit: (limit: number) => void;
  setAttributeSessionOverrun: (enabled: boolean) => void;
  setTimerMode: (mode: TimerMode) => void;
  setAdaptiveBreakRatio: (ratio: number) => void;
};

export type TimerSettingsSlice = TimerSettings & TimerSettingsActions;

export const defaultTimerSettings: Omit<
  TimerSettings,
  "createdAt" | "updatedAt"
> = {
  focusDuration: 25,
  shortBreakDuration: 5,
  longBreakDuration: 15,
  sessionCountLimit: 4,
  attributeSessionOverrun: true,
  timerMode: "pomodoro",
  adaptiveBreakRatio: 1 / 3,
};

export const isValidTimerDuration = (duration: number) =>
  Number.isFinite(duration) && duration >= 1;

export const isValidSessionCountLimit = (limit: number) =>
  Number.isInteger(limit) && limit >= 1 && limit <= 8;

export const isValidAdaptiveBreakRatio = (ratio: number) =>
  Number.isFinite(ratio) && ratio >= 0.25 && ratio <= 1 / 3;

export const computeAdaptiveBreak = (
  actualFocusInSeconds: number,
  ratio: number,
): number => Math.max(60, Math.round(actualFocusInSeconds * ratio));

export const createTimerSettingsSlice =
  <T extends TimerSettingsSlice>(): StateCreator<
    T,
    [],
    [],
    TimerSettingsSlice
  > =>
  (set) => ({
    ...defaultTimerSettings,
    createdAt: getCurrentTimestamp(),
    updatedAt: getCurrentTimestamp(),
    setFocusDuration: (focusDuration) => {
      if (isValidTimerDuration(focusDuration))
        set({
          focusDuration,
          updatedAt: getCurrentTimestamp(),
        } as Partial<T>);
    },
    setShortBreakDuration: (shortBreakDuration) => {
      if (isValidTimerDuration(shortBreakDuration)) {
        set({
          shortBreakDuration,
          updatedAt: getCurrentTimestamp(),
        } as Partial<T>);
      }
    },
    setLongBreakDuration: (longBreakDuration) => {
      if (isValidTimerDuration(longBreakDuration)) {
        set({
          longBreakDuration,
          updatedAt: getCurrentTimestamp(),
        } as Partial<T>);
      }
    },
    setSessionCountLimit: (sessionCountLimit) => {
      if (isValidSessionCountLimit(sessionCountLimit)) {
        set({
          sessionCountLimit,
          updatedAt: getCurrentTimestamp(),
        } as Partial<T>);
      }
    },
    setAttributeSessionOverrun: (attributeSessionOverrun) =>
      set({
        attributeSessionOverrun,
        updatedAt: getCurrentTimestamp(),
      } as Partial<T>),
    setTimerMode: (timerMode) =>
      set({ timerMode, updatedAt: getCurrentTimestamp() } as Partial<T>),
    setAdaptiveBreakRatio: (adaptiveBreakRatio) => {
      if (isValidAdaptiveBreakRatio(adaptiveBreakRatio)) {
        set({
          adaptiveBreakRatio,
          updatedAt: getCurrentTimestamp(),
        } as Partial<T>);
      }
    },
  });
