import * as countdownStore from "@/features/countdown-timer/stores/countdown-store";
import * as sessionHistoryStore from "@/features/countdown-timer/stores/session-history-store";
import * as sessionStore from "@/features/countdown-timer/stores/session-store";
import * as musicPlayerStore from "@/features/music-player/stores/store";
import * as subtasksStore from "@/features/tasks/stores/subtasks-store";
import * as tasksStore from "@/features/tasks/stores/tasks-store";
import * as dateStore from "./date";
import * as stores from "./index";
import { createPersistOptions, persist, simpleMigrate } from "./persist-config";
import * as themeStore from "./theme";

const featureStoreExports = [
  [stores.useCurrentTheme, themeStore.useCurrentTheme],
  [stores.useSetCurrentTheme, themeStore.useSetCurrentTheme],
  [stores.useCurrentTime, dateStore.useCurrentTime],
  [stores.useTimeFormat, dateStore.useTimeFormat],
  [stores.useTimerRunning, countdownStore.useTimerRunning],
  [stores.useSetTimerRunning, countdownStore.useSetTimerRunning],
  [stores.useFocusDuration, sessionStore.useFocusDuration],
  [stores.useSetFocusDuration, sessionStore.useSetFocusDuration],
  [stores.useSessions, sessionHistoryStore.useSessions],
  [stores.getSessionsByDateRange, sessionHistoryStore.getSessionsByDateRange],
  [stores.useTasks, tasksStore.useTasks],
  [stores.useTasksStore, tasksStore.useTasksStore],
  [stores.useSubtasks, subtasksStore.useSubtasks],
  [stores.useMusicPaused, musicPlayerStore.useMusicPaused],
  [stores.useSongs, musicPlayerStore.useSongs],
] as const;

const publicStoreExportNames = [
  "createPersistOptions",
  "simpleMigrate",
  "persist",
  "useCurrentTheme",
  "useSetCurrentTheme",
  "useProfileDisplayName",
  "useProfileBio",
  "useUpdateProfile",
  "useCurrentTime",
  "useTimeFormat",
  "useUpdateCurrentTime",
  "useSetTimeFormat",
  "useTimerRunning",
  "useTimerPaused",
  "useRemainingTimeInSeconds",
  "useStartTimeInMinutes",
  "useSessionProgressInSeconds",
  "useSetTimerRunning",
  "useSetTimerPaused",
  "useSetRemainingTimeInSeconds",
  "useSetStartTimeInMinutes",
  "useSetSessionProgressInSeconds",
  "useResetSessionProgressInSeconds",
  "useFocusDuration",
  "useShortBreakDuration",
  "useLongBreakDuration",
  "useSessionCountLimit",
  "useCurrentSessionType",
  "usePreviousSessionType",
  "useCurrentSessionCount",
  "useTotalSessionsCompleted",
  "useResetCurrentSessionCount",
  "useSetFocusDuration",
  "useSetShortBreakDuration",
  "useSetLongBreakDuration",
  "useSetSessionCountLimit",
  "useSetCurrentSessionType",
  "useSetPreviousSessionType",
  "useIncrementCurrentSessionCount",
  "useSetTotalSessionsCompleted",
  "useSessions",
  "useAddSession",
  "useRemoveSession",
  "getSessionsByDateRange",
  "getSessionsByDay",
  "useTrackedIntervals",
  "getTotalFocusTime",
  "getSessionCountsByType",
  "useTasks",
  "useTaskHistory",
  "useSetTasks",
  "useReorderTasks",
  "useAddTask",
  "useRemoveTask",
  "useToggleTaskCompletion",
  "useUpdateTask",
  "useTasksStore",
  "useSubtasks",
  "useSubtaskCount",
  "useSubtaskCoordinatorSupport",
  "useAddSubtask",
  "useUpdateSubtask",
  "useToggleSubtaskCompletion",
  "useRemoveSubtask",
  "useReorderSubtasks",
  "useSubtasksStore",
  "useCalendarStore",
  "useScheduledOccurrences",
  "useSleepScheduleStore",
  "useSleepScheduleSettings",
  "useActualSleepRecords",
  "useSleepMigrationRecovery",
  "startSleepScheduleCoordinator",
  "useChosenSongId",
  "useMusicPaused",
  "useShowVolumeSlider",
  "useSongs",
  "useVolume",
  "useSetChosenSongId",
  "useSetMusicPaused",
  "useSetShowVolumeSlider",
  "useSetSongs",
  "useSetVolume",
  "useEntries",
  "useNotes",
  "useGetEntryByDate",
  "useSaveEntry",
  "useGetNotesByDate",
  "useCreateNote",
  "useUpdateNote",
  "useDeleteNote",
  "useGetStreak",
  "useBrainDumpThoughts",
  "useBrainDumpReadStatus",
  "useBrainDumpReadError",
  "useBrainDumpCrossTabSupported",
  "useBrainDumpCaptureDraft",
  "setBrainDumpCaptureDraft",
  "startBrainDumpCoordinator",
  "dispatchBrainDumpCommand",
  "retryReadBrainDumpThoughts",
  "useNavbarIsOpen",
  "useToggleNavbar",
  "useOpenNavbar",
  "useCloseNavbar",
] as const;

describe("central store exports", () => {
  it("exposes the complete public store contract", () => {
    expect(Object.keys(stores).sort()).toEqual(
      [...publicStoreExportNames].sort(),
    );
  });

  it("re-exports the shared persistence helpers", () => {
    expect(stores.createPersistOptions).toBe(createPersistOptions);
    expect(stores.simpleMigrate).toBe(simpleMigrate);
    expect(stores.persist).toBe(persist);
  });

  it("re-exports representative hooks and store accessors from feature modules", () => {
    for (const [barrelExport, featureExport] of featureStoreExports) {
      expect(barrelExport).toBe(featureExport);
    }
  });
});
