import { create } from "zustand";
import { persist } from "zustand/middleware";
import dayjs from "dayjs";
import { createPersistOptions, simpleMigrate } from "./persist-config";

export type TimeFormat = "12h" | "24h";

const timeFormatPatterns: Record<TimeFormat, string> = {
  "12h": "hh:mm:ss A",
  "24h": "HH:mm:ss",
};

const defaultTimeFormat: TimeFormat = "12h";

type DateState = {
  currentTime: string;
  timeFormat: TimeFormat;
};

type DateActions = {
  updateCurrentTime: () => void;
  setTimeFormat: (format: TimeFormat) => void;
};

const useDateStore = create<DateState & DateActions>()(
  persist(
    (set) => ({
      currentTime: dayjs().format(timeFormatPatterns[defaultTimeFormat]),
      timeFormat: defaultTimeFormat,

      updateCurrentTime: () =>
        set((state) => ({
          currentTime: dayjs().format(timeFormatPatterns[state.timeFormat]),
        })),

      setTimeFormat: (format: TimeFormat) =>
        set(() => ({
          timeFormat: format,
          currentTime: dayjs().format(timeFormatPatterns[format]),
        })),
    }),
    createPersistOptions({
      name: "date-store",
      version: 1,
      partialize: (state) => ({ timeFormat: state.timeFormat }),
      migrate: simpleMigrate<DateState & DateActions>,
    }),
  ),
);

// State

export const useCurrentTime = () => useDateStore((state) => state.currentTime);

export const useTimeFormat = () => useDateStore((state) => state.timeFormat);

// Actions

export const useUpdateCurrentTime = () =>
  useDateStore((state) => state.updateCurrentTime);

export const useSetTimeFormat = () =>
  useDateStore((state) => state.setTimeFormat);

export { timeFormatPatterns };
