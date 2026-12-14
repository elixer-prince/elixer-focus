import { useTasksStore } from "@/features/tasks/stores/tasks-store";
import { useSubtasksStore } from "@/features/tasks/stores/subtasks-store";
import { useJournalStore } from "@/features/journal/stores/journal-store";
import { useCalendarStore } from "@/features/calendar/stores/calendar-store";
import { useSleepScheduleStore } from "@/features/sleep-schedule/stores/sleep-schedule-store";
import { useBrainDumpStore } from "@/features/brain-dump/stores/brain-dump-store";
import { applySyncedBrainDumpThoughts } from "@/features/brain-dump/services/brain-dump-coordinator";
import {
  createIdleStopwatchState,
  useCountdownTimerStore,
} from "@/features/countdown-timer/stores/countdown-store";
import { useSessionStore } from "@/features/countdown-timer/stores/session-store";
import { useSessionHistoryStore } from "@/features/countdown-timer/stores/session-history-store";
import { restoreActiveTimerSnapshot } from "@/features/countdown-timer/services/timer-coordinator";
import type {
  ActiveTimerSnapshot,
  StopwatchState,
} from "@/features/countdown-timer/types/active-timer";
import { useProfileStore } from "@/features/profile/stores/profile-store";
import { useMusicPlayerStore } from "@/features/music-player/stores/store";
import {
  useBackgroundStore,
  type BackgroundAsset,
} from "@/features/backgrounds/stores/background-store";
import { validThemeNames } from "@/config/themes";
import { useThemeStore } from "@/stores/theme";
import type { Task, Subtask } from "@elixer-focus/shared/tasks";
import type { DailyEntry, JournalNote } from "@/features/journal/types/journal";
import type {
  RecurrenceSeries,
  RecurrenceRuleSegment,
  ScheduledOccurrence,
} from "@/features/calendar/types/calendar";
import type {
  SleepScheduleSettings,
  ActualSleepRecord,
  SleepEventMigrationRecovery,
} from "@/features/sleep-schedule/types/sleep-schedule";
import type { BrainDumpThought } from "@/features/brain-dump/types/brain-dump";
import type { TimerSettings } from "@elixer-focus/shared/timer";
import type { CompletedSession } from "@/features/countdown-timer/types/completed-session";
import type { TrackedInterval } from "@/features/countdown-timer/types/tracked-interval";
import type { Song } from "@/features/music-player/types/song";

import type { SyncEntity } from "@/features/sync/services/sync-api";

export type FeatureAdapter = {
  key: string;
  singleton?: boolean;
  skipDeletes?: boolean;
  extract: () => SyncEntity[];
  apply: (
    entities: SyncEntity[],
    context?: { clockOffsetMs?: number },
  ) => void | Promise<void>;
  subscribe: (listener: () => void) => () => void;
};

const toIso = (value: number | undefined): string | undefined =>
  value === undefined ? undefined : new Date(value).toISOString();

const toMillis = (value: unknown): number | undefined => {
  if (typeof value !== "string") return undefined;
  const parsed = Date.parse(value);
  return Number.isNaN(parsed) ? undefined : parsed;
};

// Pull responses are incremental deltas since lastSyncVersion, so apply must
// merge by id instead of replacing local state: upserted entities update,
// tombstoned entities (deletedAt set) are removed, untouched entities stay.
const mergeSyncedEntities = <T extends { id: string }>(
  current: T[],
  entities: SyncEntity[],
  toEntity: (entity: SyncEntity) => T,
): T[] => {
  const byId = new Map(current.map((item) => [item.id, item]));
  entities.forEach((entity) => {
    if (entity.id == null) return;
    const id = String(entity.id);
    if (entity.deletedAt != null) {
      byId.delete(id);
    } else {
      byId.set(id, toEntity(entity));
    }
  });
  return [...byId.values()];
};

const taskToEntity = (task: Task): SyncEntity => ({
  id: task.id,
  title: task.title,
  category: task.category,
  isCompleted: task.isCompleted,
  isSelected: task.isSelected,
  createdAt: toIso(task.createdAt),
  updatedAt: toIso(task.updatedAt),
  ...(task.description !== undefined && { description: task.description }),
  ...(task.completedAt !== undefined && {
    completedAt: toIso(task.completedAt),
  }),
  ...(task.defaultDurationMinutes !== undefined && {
    defaultDurationMinutes: task.defaultDurationMinutes,
  }),
  ...(task.archivedAt !== undefined && { archivedAt: toIso(task.archivedAt) }),
  ...(task.dueAt !== undefined && { dueAt: toIso(task.dueAt) }),
});

const entityToTask = (entity: SyncEntity): Task => ({
  id: String(entity.id),
  title: String(entity.title),
  category: entity.category as Task["category"],
  isCompleted: Boolean(entity.isCompleted),
  isSelected: Boolean(entity.isSelected),
  createdAt: toMillis(entity.createdAt) ?? Date.now(),
  updatedAt: toMillis(entity.updatedAt) ?? Date.now(),
  ...(entity.description != null && {
    description: String(entity.description),
  }),
  ...(entity.completedAt != null && {
    completedAt: toMillis(entity.completedAt),
  }),
  ...(entity.defaultDurationMinutes != null && {
    defaultDurationMinutes: Number(entity.defaultDurationMinutes),
  }),
  ...(entity.archivedAt != null && {
    archivedAt: toMillis(entity.archivedAt),
  }),
  ...(entity.dueAt != null && { dueAt: toMillis(entity.dueAt) }),
});

const tasksAdapter: FeatureAdapter = {
  key: "tasks",
  extract: () => useTasksStore.getState().tasks.map(taskToEntity),
  apply: (entities) => {
    const store = useTasksStore.getState();
    useTasksStore.setState({
      tasks: mergeSyncedEntities(store.tasks, entities, entityToTask),
    });
  },
  subscribe: (listener) => useTasksStore.subscribe(listener),
};

const subtaskToEntity = (subtask: Subtask): SyncEntity => ({
  id: subtask.id,
  taskId: subtask.taskId,
  parentSubtaskId: subtask.parentSubtaskId,
  title: subtask.title,
  isCompleted: subtask.isCompleted,
  position: subtask.position,
  createdAt: toIso(subtask.createdAt),
  updatedAt: toIso(subtask.updatedAt),
});

const entityToSubtask = (entity: SyncEntity): Subtask => ({
  id: String(entity.id),
  taskId: String(entity.taskId),
  parentSubtaskId:
    entity.parentSubtaskId === null || entity.parentSubtaskId === undefined
      ? null
      : String(entity.parentSubtaskId),
  title: String(entity.title),
  isCompleted: Boolean(entity.isCompleted),
  position: Number(entity.position),
  createdAt: toMillis(entity.createdAt) ?? Date.now(),
  updatedAt: toMillis(entity.updatedAt) ?? Date.now(),
});

const subtasksAdapter: FeatureAdapter = {
  key: "subtasks",
  extract: () => useSubtasksStore.getState().subtasks.map(subtaskToEntity),
  apply: (entities) => {
    const store = useSubtasksStore.getState();
    store.setSubtasks(
      mergeSyncedEntities(store.subtasks, entities, entityToSubtask),
    );
  },
  subscribe: (listener) => useSubtasksStore.subscribe(listener),
};

/*-------------------------------------
| Journal entries
|-------------------------------------*/

const journalEntryToEntity = (entry: DailyEntry): SyncEntity => ({
  id: entry.id,
  date: entry.date,
  content: entry.content,
  createdAt: toIso(entry.createdAt),
  updatedAt: toIso(entry.updatedAt),
});

const entityToJournalEntry = (entity: SyncEntity): DailyEntry => ({
  id: String(entity.id),
  date: String(entity.date),
  userId: null,
  content: String(entity.content),
  createdAt: toMillis(entity.createdAt) ?? Date.now(),
  updatedAt: toMillis(entity.updatedAt) ?? Date.now(),
});

const journalEntriesAdapter: FeatureAdapter = {
  key: "journalEntries",
  extract: () => {
    const { entries } = useJournalStore.getState();
    return entries.map(journalEntryToEntity);
  },
  apply: (entities) => {
    const store = useJournalStore.getState();
    useJournalStore.setState({
      entries: mergeSyncedEntities(
        store.entries,
        entities,
        entityToJournalEntry,
      ),
    });
  },
  subscribe: (listener) => useJournalStore.subscribe(listener),
};

/*-------------------------------------
| Journal notes
|-------------------------------------*/

const journalNoteToEntity = (note: JournalNote): SyncEntity => ({
  id: note.id,
  dailyEntryId: note.dailyEntryId,
  title: note.title,
  content: note.content,
  mood: note.mood,
  imageUrls: note.imageUrls,
  sessionId: note.sessionId,
  noteType: note.noteType,
  createdAt: toIso(note.createdAt),
  updatedAt: toIso(note.updatedAt),
});

const entityToJournalNote = (entity: SyncEntity): JournalNote => ({
  id: String(entity.id),
  dailyEntryId: String(entity.dailyEntryId),
  userId: null,
  title: String(entity.title),
  content: String(entity.content),
  mood: entity.mood != null ? String(entity.mood) : null,
  imageUrls: Array.isArray(entity.imageUrls)
    ? entity.imageUrls.map(String)
    : [],
  sessionId:
    entity.sessionId === null || entity.sessionId === undefined
      ? null
      : String(entity.sessionId),
  noteType: entity.noteType as JournalNote["noteType"],
  createdAt: toMillis(entity.createdAt) ?? Date.now(),
  updatedAt: toMillis(entity.updatedAt) ?? Date.now(),
});

const journalNotesAdapter: FeatureAdapter = {
  key: "journalNotes",
  extract: () => {
    const { notes } = useJournalStore.getState();
    return notes.map(journalNoteToEntity);
  },
  apply: (entities) => {
    const store = useJournalStore.getState();
    useJournalStore.setState({
      notes: mergeSyncedEntities(store.notes, entities, entityToJournalNote),
    });
  },
  subscribe: (listener) => useJournalStore.subscribe(listener),
};
/*-------------------------------------
| Calendar recurrence series
|-------------------------------------*/

const seriesToEntity = (series: RecurrenceSeries): SyncEntity => ({
  id: series.id,
  taskId: series.taskId,
  startDate: series.startDate,
  isActive: series.isActive,
  createdAt: toIso(series.createdAt),
  updatedAt: toIso(series.updatedAt),
});

const entityToSeries = (entity: SyncEntity): RecurrenceSeries => ({
  id: String(entity.id),
  taskId: String(entity.taskId),
  startDate: String(entity.startDate),
  isActive: Boolean(entity.isActive),
  createdAt: toMillis(entity.createdAt) ?? Date.now(),
  updatedAt: toMillis(entity.updatedAt) ?? Date.now(),
});

const calendarSeriesAdapter: FeatureAdapter = {
  key: "calendarRecurrenceSeries",
  extract: () => {
    const { recurrenceSeries } = useCalendarStore.getState();
    return recurrenceSeries.map(seriesToEntity);
  },
  apply: (entities) => {
    const store = useCalendarStore.getState();
    useCalendarStore.setState({
      ...store,
      recurrenceSeries: mergeSyncedEntities(
        store.recurrenceSeries,
        entities,
        entityToSeries,
      ),
    });
  },
  subscribe: (listener) => useCalendarStore.subscribe(listener),
};
/*-------------------------------------
| Calendar recurrence rule segments
|-------------------------------------*/

const segmentToEntity = (segment: RecurrenceRuleSegment): SyncEntity => ({
  id: segment.id,
  seriesId: segment.seriesId,
  effectiveFrom: segment.effectiveFrom,
  ...(segment.effectiveThrough !== undefined && {
    effectiveThrough: segment.effectiveThrough,
  }),
  frequency: segment.frequency,
  interval: segment.interval,
  ...(segment.weekdays !== undefined && { weekdays: segment.weekdays }),
  ...(segment.monthlyMode !== undefined && {
    monthlyMode: segment.monthlyMode,
  }),
  ...(segment.monthDay !== undefined && { monthDay: segment.monthDay }),
  ...(segment.weekday !== undefined && { weekday: segment.weekday }),
  ...(segment.weekdayOrdinal !== undefined && {
    weekdayOrdinal: segment.weekdayOrdinal,
  }),
  ...(segment.startTime !== undefined && { startTime: segment.startTime }),
  ...(segment.durationMinutes !== undefined && {
    durationMinutes: segment.durationMinutes,
  }),
  ...(segment.endDate !== undefined && { endDate: segment.endDate }),
  ...(segment.occurrenceCount !== undefined && {
    occurrenceCount: segment.occurrenceCount,
  }),
  createdAt: toIso(segment.createdAt),
  updatedAt: toIso(segment.updatedAt),
});

const entityToSegment = (entity: SyncEntity): RecurrenceRuleSegment => ({
  id: String(entity.id),
  seriesId: String(entity.seriesId),
  effectiveFrom: String(entity.effectiveFrom),
  ...(entity.effectiveThrough != null && {
    effectiveThrough: String(entity.effectiveThrough),
  }),
  frequency: entity.frequency as RecurrenceRuleSegment["frequency"],
  interval: Number(entity.interval),
  ...(entity.weekdays != null && { weekdays: entity.weekdays as number[] }),
  ...(entity.monthlyMode != null && {
    monthlyMode: entity.monthlyMode as RecurrenceRuleSegment["monthlyMode"],
  }),
  ...(entity.monthDay != null && { monthDay: Number(entity.monthDay) }),
  ...(entity.weekday != null && { weekday: Number(entity.weekday) }),
  ...(entity.weekdayOrdinal != null && {
    weekdayOrdinal:
      entity.weekdayOrdinal as RecurrenceRuleSegment["weekdayOrdinal"],
  }),
  ...(entity.startTime != null && { startTime: String(entity.startTime) }),
  ...(entity.durationMinutes != null && {
    durationMinutes: Number(entity.durationMinutes),
  }),
  ...(entity.endDate != null && { endDate: String(entity.endDate) }),
  ...(entity.occurrenceCount != null && {
    occurrenceCount: Number(entity.occurrenceCount),
  }),
  createdAt: toMillis(entity.createdAt) ?? Date.now(),
  updatedAt: toMillis(entity.updatedAt) ?? Date.now(),
});

const calendarSegmentsAdapter: FeatureAdapter = {
  key: "calendarRecurrenceRuleSegments",
  extract: () => {
    const { recurrenceRuleSegments } = useCalendarStore.getState();
    return recurrenceRuleSegments.map(segmentToEntity);
  },
  apply: (entities) => {
    const store = useCalendarStore.getState();
    useCalendarStore.setState({
      ...store,
      recurrenceRuleSegments: mergeSyncedEntities(
        store.recurrenceRuleSegments,
        entities,
        entityToSegment,
      ),
    });
  },
  subscribe: (listener) => useCalendarStore.subscribe(listener),
};

/*-------------------------------------
| Calendar scheduled occurrences
|-------------------------------------*/

const occurrenceToEntity = (occurrence: ScheduledOccurrence): SyncEntity => ({
  id: occurrence.id,
  taskId: occurrence.taskId,
  ...(occurrence.seriesId !== undefined && { seriesId: occurrence.seriesId }),
  ...(occurrence.segmentId !== undefined && {
    segmentId: occurrence.segmentId,
  }),
  date: occurrence.date,
  ...(occurrence.startTime !== undefined && {
    startTime: occurrence.startTime,
  }),
  ...(occurrence.durationMinutes !== undefined && {
    durationMinutes: occurrence.durationMinutes,
  }),
  title: occurrence.title,
  ...(occurrence.description !== undefined && {
    description: occurrence.description,
  }),
  category: occurrence.category,
  isCompleted: occurrence.isCompleted,
  ...(occurrence.completedAt !== undefined && {
    completedAt: toIso(occurrence.completedAt),
  }),
  isSkipped: occurrence.isSkipped,
  createdAt: toIso(occurrence.createdAt),
  updatedAt: toIso(occurrence.updatedAt),
});

const entityToOccurrence = (entity: SyncEntity): ScheduledOccurrence => ({
  id: String(entity.id),
  taskId: String(entity.taskId),
  ...(entity.seriesId != null && { seriesId: String(entity.seriesId) }),
  ...(entity.segmentId != null && { segmentId: String(entity.segmentId) }),
  date: String(entity.date),
  ...(entity.startTime != null && { startTime: String(entity.startTime) }),
  ...(entity.durationMinutes != null && {
    durationMinutes: Number(entity.durationMinutes),
  }),
  title: String(entity.title),
  ...(entity.description != null && {
    description: String(entity.description),
  }),
  category: entity.category as ScheduledOccurrence["category"],
  isCompleted: Boolean(entity.isCompleted),
  ...(entity.completedAt != null && {
    completedAt: toMillis(entity.completedAt),
  }),
  isSkipped: Boolean(entity.isSkipped),
  createdAt: toMillis(entity.createdAt) ?? Date.now(),
  updatedAt: toMillis(entity.updatedAt) ?? Date.now(),
});

const calendarOccurrencesAdapter: FeatureAdapter = {
  key: "calendarScheduledOccurrences",
  extract: () => {
    const { scheduledOccurrences } = useCalendarStore.getState();
    return scheduledOccurrences.map(occurrenceToEntity);
  },
  apply: (entities) => {
    const store = useCalendarStore.getState();
    useCalendarStore.setState({
      ...store,
      scheduledOccurrences: mergeSyncedEntities(
        store.scheduledOccurrences,
        entities,
        entityToOccurrence,
      ),
    });
  },
  subscribe: (listener) => useCalendarStore.subscribe(listener),
};
/*-------------------------------------
| Sleep schedule settings (singleton)
|-------------------------------------*/

const sleepSettingsToEntity = (
  settings: SleepScheduleSettings,
): SyncEntity => ({
  wakeTime: settings.wakeTime,
  targetSleepDurationMinutes: settings.targetSleepDurationMinutes,
  bedTimeOverride: settings.bedTimeOverride,
  createdAt: toIso(settings.createdAt),
  updatedAt: toIso(settings.updatedAt),
});

const entityToSleepSettings = (entity: SyncEntity): SleepScheduleSettings => ({
  wakeTime:
    entity.wakeTime === null || entity.wakeTime === undefined
      ? null
      : String(entity.wakeTime),
  targetSleepDurationMinutes: Number(entity.targetSleepDurationMinutes),
  bedTimeOverride:
    entity.bedTimeOverride === null || entity.bedTimeOverride === undefined
      ? null
      : String(entity.bedTimeOverride),
  createdAt: toMillis(entity.createdAt) ?? Date.now(),
  updatedAt: toMillis(entity.updatedAt) ?? Date.now(),
});

const sleepScheduleSettingsAdapter: FeatureAdapter = {
  key: "sleepScheduleSettings",
  singleton: true,
  extract: () => {
    const { settings } = useSleepScheduleStore.getState();
    return [sleepSettingsToEntity(settings)];
  },
  apply: (entities) => {
    if (!entities[0]) return;
    const settings = entityToSleepSettings(entities[0]);
    const store = useSleepScheduleStore.getState();
    useSleepScheduleStore.setState({
      ...store,
      settings,
    });
  },
  subscribe: (listener) => useSleepScheduleStore.subscribe(listener),
};

/*-------------------------------------
| Sleep actual records
|-------------------------------------*/

const sleepRecordToEntity = (record: ActualSleepRecord): SyncEntity => ({
  id: record.id,
  sleepDate: record.sleepDate,
  // bedAt/wakeAt are epoch milliseconds on the wire, not ISO strings.
  bedAt: record.bedAt,
  wakeAt: record.wakeAt,
  createdAt: toIso(record.createdAt),
  updatedAt: toIso(record.updatedAt),
});

const entityToSleepRecord = (entity: SyncEntity): ActualSleepRecord => ({
  id: String(entity.id),
  sleepDate: String(entity.sleepDate),
  bedAt: Number(entity.bedAt),
  wakeAt: entity.wakeAt == null ? null : Number(entity.wakeAt),
  createdAt: toMillis(entity.createdAt) ?? Date.now(),
  updatedAt: toMillis(entity.updatedAt) ?? Date.now(),
});

const sleepActualRecordsAdapter: FeatureAdapter = {
  key: "sleepActualRecords",
  extract: () => {
    const { actualRecords } = useSleepScheduleStore.getState();
    return actualRecords.map(sleepRecordToEntity);
  },
  apply: (entities) => {
    const store = useSleepScheduleStore.getState();
    useSleepScheduleStore.setState({
      ...store,
      actualRecords: mergeSyncedEntities(
        store.actualRecords,
        entities,
        entityToSleepRecord,
      ),
    });
  },
  subscribe: (listener) => useSleepScheduleStore.subscribe(listener),
};

/*-------------------------------------
| Sleep recovery entries
|-------------------------------------*/

const recoveryEntryToEntity = (
  entry: SleepEventMigrationRecovery,
): SyncEntity => ({
  id: entry.id,
  legacyEvent: entry.legacyEvent,
  reason: entry.reason,
  createdAt: toIso(entry.createdAt),
  updatedAt: toIso(entry.updatedAt),
});

const entityToRecoveryEntry = (
  entity: SyncEntity,
): SleepEventMigrationRecovery => ({
  id: String(entity.id),
  legacyEvent: entity.legacyEvent,
  reason: entity.reason as SleepEventMigrationRecovery["reason"],
  createdAt: toMillis(entity.createdAt) ?? Date.now(),
  updatedAt: toMillis(entity.updatedAt) ?? Date.now(),
});

const sleepRecoveryEntriesAdapter: FeatureAdapter = {
  key: "sleepRecoveryEntries",
  extract: () => {
    const { recoveryEntries } = useSleepScheduleStore.getState();
    return recoveryEntries.map(recoveryEntryToEntity);
  },
  apply: (entities) => {
    const store = useSleepScheduleStore.getState();
    useSleepScheduleStore.setState({
      ...store,
      recoveryEntries: mergeSyncedEntities(
        store.recoveryEntries,
        entities,
        entityToRecoveryEntry,
      ),
    });
  },
  subscribe: (listener) => useSleepScheduleStore.subscribe(listener),
};
/*-------------------------------------
| Brain dump thoughts
|-------------------------------------*/

const brainDumpThoughtToEntity = (thought: BrainDumpThought): SyncEntity => ({
  id: thought.id,
  content: thought.content,
  createdAt: toIso(thought.createdAt),
  updatedAt: toIso(thought.updatedAt),
  lastMutationId: thought.lastMutationId,
});

const entityToBrainDumpThought = (entity: SyncEntity): BrainDumpThought => ({
  id: String(entity.id),
  content: String(entity.content),
  createdAt: toMillis(entity.createdAt) ?? Date.now(),
  updatedAt: toMillis(entity.updatedAt) ?? Date.now(),
  lastMutationId: String(entity.lastMutationId),
  userId: null,
});

const brainDumpThoughtsAdapter: FeatureAdapter = {
  key: "brainDumpThoughts",
  extract: () => {
    const { thoughts } = useBrainDumpStore.getState();
    return thoughts.map(brainDumpThoughtToEntity);
  },
  apply: (entities) => {
    const thoughts = mergeSyncedEntities(
      useBrainDumpStore.getState().thoughts,
      entities,
      entityToBrainDumpThought,
    );
    applySyncedBrainDumpThoughts(thoughts);
  },
  subscribe: (listener) => useBrainDumpStore.subscribe(listener),
};
/*-------------------------------------
| Timer settings (singleton)
|-------------------------------------*/

const timerSettingsToEntity = (settings: TimerSettings): SyncEntity => ({
  focusDuration: settings.focusDuration,
  shortBreakDuration: settings.shortBreakDuration,
  longBreakDuration: settings.longBreakDuration,
  sessionCountLimit: settings.sessionCountLimit,
  attributeSessionOverrun: settings.attributeSessionOverrun,
  timerMode: settings.timerMode,
  adaptiveBreakRatio: settings.adaptiveBreakRatio,
  createdAt: toIso(settings.createdAt),
  updatedAt: toIso(settings.updatedAt),
});

const entityToTimerSettings = (entity: SyncEntity): TimerSettings => ({
  focusDuration: Number(entity.focusDuration),
  shortBreakDuration: Number(entity.shortBreakDuration),
  longBreakDuration: Number(entity.longBreakDuration),
  sessionCountLimit: Number(entity.sessionCountLimit),
  attributeSessionOverrun: Boolean(entity.attributeSessionOverrun),
  timerMode: entity.timerMode as TimerSettings["timerMode"],
  adaptiveBreakRatio: Number(entity.adaptiveBreakRatio),
  createdAt: toMillis(entity.createdAt) ?? Date.now(),
  updatedAt: toMillis(entity.updatedAt) ?? Date.now(),
});

const timerSettingsAdapter: FeatureAdapter = {
  key: "timerSettings",
  singleton: true,
  extract: () => {
    const store = useSessionStore.getState();
    return [timerSettingsToEntity(store)];
  },
  apply: (entities) => {
    if (!entities[0]) return;
    useSessionStore.setState(entityToTimerSettings(entities[0]));
  },
  subscribe: (listener) => useSessionStore.subscribe(listener),
};

const activeTimerToEntity = (snapshot: ActiveTimerSnapshot): SyncEntity => ({
  status: snapshot.status,
  currentSessionType: snapshot.currentSessionType,
  currentSessionCount: snapshot.currentSessionCount,
  sessionDurationSeconds: snapshot.sessionDurationSeconds,
  sessionProgressSeconds: snapshot.sessionProgressSeconds,
  segmentStartedAt: snapshot.segmentStartedAt,
  endsAt: snapshot.endsAt,
  pausedRemainingSeconds: snapshot.pausedRemainingSeconds,
  timerRunId: snapshot.timerRunId,
  activeRunDurationSeconds: snapshot.activeRunDurationSeconds,
  adaptiveBreakOverrideSeconds: snapshot.adaptiveBreakOverrideSeconds,
  stopwatchState:
    snapshot.stopwatchState ??
    useCountdownTimerStore.getState().stopwatchState ??
    createIdleStopwatchState(),
  transitionId: snapshot.transitionId,
  createdAt: snapshot.createdAt,
  updatedAt: snapshot.updatedAt,
});

const entityToStopwatchState = (value: unknown): StopwatchState => {
  if (typeof value !== "object" || value === null || Array.isArray(value)) {
    return createIdleStopwatchState();
  }

  const state = value as Partial<StopwatchState>;
  if (
    !["idle", "running", "paused", "stopped"].includes(String(state.status)) ||
    typeof state.elapsedMilliseconds !== "number" ||
    !Number.isInteger(state.elapsedMilliseconds) ||
    state.elapsedMilliseconds < 0 ||
    (state.segmentStartedAt !== null &&
      typeof state.segmentStartedAt !== "string") ||
    typeof state.resumeOnModeReturn !== "boolean" ||
    typeof state.resumeCountdownOnReturn !== "boolean"
  ) {
    return createIdleStopwatchState();
  }

  return state as StopwatchState;
};

const entityToActiveTimerSnapshot = (
  entity: SyncEntity,
): ActiveTimerSnapshot => ({
  status: entity.status as ActiveTimerSnapshot["status"],
  currentSessionType:
    entity.currentSessionType as ActiveTimerSnapshot["currentSessionType"],
  currentSessionCount: Number(entity.currentSessionCount),
  sessionDurationSeconds: Number(entity.sessionDurationSeconds),
  sessionProgressSeconds: Number(entity.sessionProgressSeconds),
  segmentStartedAt:
    entity.segmentStartedAt == null ? null : String(entity.segmentStartedAt),
  endsAt: entity.endsAt == null ? null : String(entity.endsAt),
  pausedRemainingSeconds:
    entity.pausedRemainingSeconds == null
      ? null
      : Number(entity.pausedRemainingSeconds),
  timerRunId: entity.timerRunId == null ? null : String(entity.timerRunId),
  activeRunDurationSeconds:
    entity.activeRunDurationSeconds == null
      ? null
      : Number(entity.activeRunDurationSeconds),
  adaptiveBreakOverrideSeconds:
    entity.adaptiveBreakOverrideSeconds == null
      ? null
      : Number(entity.adaptiveBreakOverrideSeconds),
  stopwatchState: entityToStopwatchState(entity.stopwatchState),
  transitionId: String(entity.transitionId),
  createdAt: String(entity.createdAt),
  updatedAt: String(entity.updatedAt),
});

const activeTimerAdapter: FeatureAdapter = {
  key: "activeTimer",
  singleton: true,
  extract: () => {
    const snapshot = useCountdownTimerStore.getState().activeTimerSnapshot;
    return snapshot ? [activeTimerToEntity(snapshot)] : [];
  },
  apply: (entities) => {
    if (!entities[0]) return;
    return restoreActiveTimerSnapshot(entityToActiveTimerSnapshot(entities[0]));
  },
  subscribe: (listener) => useCountdownTimerStore.subscribe(listener),
};

/*-------------------------------------
| Completed sessions (idempotency)
|-------------------------------------*/

const completedSessionToEntity = (session: CompletedSession): SyncEntity => ({
  id: session.id,
  sessionType: session.sessionType,
  durationInSeconds: session.durationInSeconds,
  completedAt: toIso(session.completedAt),
  createdAt: toIso(session.createdAt),
  updatedAt: toIso(session.updatedAt),
});

const entityToCompletedSession = (entity: SyncEntity): CompletedSession => ({
  id: String(entity.id),
  sessionType: entity.sessionType as CompletedSession["sessionType"],
  durationInSeconds: Number(entity.durationInSeconds),
  completedAt: toMillis(entity.completedAt) ?? Date.now(),
  createdAt: toMillis(entity.createdAt) ?? Date.now(),
  updatedAt: toMillis(entity.updatedAt) ?? Date.now(),
});

const completedSessionsAdapter: FeatureAdapter = {
  key: "completedSessions",
  extract: () =>
    useSessionHistoryStore.getState().sessions.map(completedSessionToEntity),
  apply: (entities) => {
    const store = useSessionHistoryStore.getState();
    useSessionHistoryStore.setState({
      sessions: mergeSyncedEntities(
        store.sessions,
        entities,
        entityToCompletedSession,
      ),
    });
  },
  subscribe: (listener) => useSessionHistoryStore.subscribe(listener),
};

/*-------------------------------------
| Tracked intervals (idempotency)
|-------------------------------------*/

const trackedIntervalToEntity = (interval: TrackedInterval): SyncEntity => ({
  id: interval.id,
  kind: interval.kind,
  startedAt: toIso(interval.startedAt),
  ...(interval.endedAt !== null && { endedAt: toIso(interval.endedAt) }),
  ...(interval.sessionId !== null && { sessionId: interval.sessionId }),
  createdAt: toIso(interval.createdAt),
  updatedAt: toIso(interval.updatedAt),
});

const entityToTrackedInterval = (entity: SyncEntity): TrackedInterval => ({
  id: String(entity.id),
  kind: entity.kind as TrackedInterval["kind"],
  startedAt: toMillis(entity.startedAt) ?? Date.now(),
  endedAt: entity.endedAt == null ? null : toMillis(entity.endedAt)!,
  sessionId: entity.sessionId == null ? null : String(entity.sessionId),
  userId: null,
  createdAt: toMillis(entity.createdAt) ?? Date.now(),
  updatedAt: toMillis(entity.updatedAt) ?? Date.now(),
});

const trackedIntervalsAdapter: FeatureAdapter = {
  key: "trackedIntervals",
  extract: () =>
    useSessionHistoryStore
      .getState()
      .trackedIntervals.map(trackedIntervalToEntity),
  apply: (entities) => {
    const store = useSessionHistoryStore.getState();
    useSessionHistoryStore.setState({
      trackedIntervals: mergeSyncedEntities(
        store.trackedIntervals,
        entities,
        entityToTrackedInterval,
      ),
    });
  },
  subscribe: (listener) => useSessionHistoryStore.subscribe(listener),
};
/*-------------------------------------
| Profile (singleton)
|-------------------------------------*/

const profileToEntity = (): SyncEntity => {
  const { displayName, bio, createdAt, updatedAt } = useProfileStore.getState();
  return {
    displayName,
    bio,
    createdAt: toIso(createdAt),
    updatedAt: toIso(updatedAt),
  };
};

const entityToProfile = (entity: SyncEntity) => ({
  displayName: String(entity.displayName ?? "Focus User"),
  bio: String(entity.bio ?? ""),
  createdAt: toMillis(entity.createdAt),
  updatedAt: toMillis(entity.updatedAt),
});

const profileAdapter: FeatureAdapter = {
  key: "profile",
  singleton: true,
  extract: () => [profileToEntity()],
  apply: (entities) => {
    if (!entities[0]) return;
    const profile = entityToProfile(entities[0]);
    const store = useProfileStore.getState();
    store.updateProfile(profile.displayName, profile.bio);
    if (profile.createdAt != null || profile.updatedAt != null) {
      useProfileStore.setState({
        createdAt: profile.createdAt ?? store.createdAt,
        updatedAt: profile.updatedAt ?? store.updatedAt,
      });
    }
  },
  subscribe: (listener) => useProfileStore.subscribe(listener),
};

const themeSettingsAdapter: FeatureAdapter = {
  key: "themeSettings",
  singleton: true,
  extract: () => {
    const { currentTheme, createdAt, updatedAt } = useThemeStore.getState();
    return [
      {
        theme: currentTheme,
        createdAt: toIso(createdAt),
        updatedAt: toIso(updatedAt),
      },
    ];
  },
  apply: (entities, context) => {
    const entity = entities[0];
    if (!entity) return;

    const store = useThemeStore.getState();
    const preserveLocalSelection = store.themeSelectionChangedDuringSync;
    const localSelection = preserveLocalSelection
      ? {
          currentTheme: store.currentTheme,
          createdAt: store.createdAt,
          updatedAt: store.updatedAt,
        }
      : null;
    const remoteTheme = String(entity.theme ?? "");
    const remoteThemeIsSupported = validThemeNames.has(remoteTheme);
    const remoteCreatedAt = toMillis(entity.createdAt);
    const remoteUpdatedAt = toMillis(entity.updatedAt);

    useThemeStore.setState({
      currentTheme: remoteThemeIsSupported ? remoteTheme : store.currentTheme,
      createdAt: remoteCreatedAt ?? store.createdAt,
      updatedAt: remoteUpdatedAt ?? store.updatedAt,
      themeSyncInitialized: true,
      themeSyncRequestStarted: false,
      themeSyncRequestInFlight: false,
      themeSelectionChangedDuringSync: false,
      themeSyncNeedsPush: false,
    });

    if (localSelection && localSelection.currentTheme !== remoteTheme) {
      const localAccountUpdatedAt =
        remoteUpdatedAt === undefined
          ? 0
          : remoteUpdatedAt - (context?.clockOffsetMs ?? 0);

      useThemeStore.setState({
        currentTheme: localSelection.currentTheme,
        createdAt: localSelection.createdAt,
        updatedAt: Math.max(
          localSelection.updatedAt,
          localAccountUpdatedAt + 1,
        ),
        themeSyncNeedsPush: true,
      });
    }
  },
  subscribe: (listener) => useThemeStore.subscribe(listener),
};

const backgroundAssetToEntity = (asset: BackgroundAsset): SyncEntity => ({
  id: asset.id,
  title: asset.title,
  mediaType: asset.mediaType,
  contentType: asset.contentType,
  sizeBytes: asset.sizeBytes,
  createdAt: toIso(asset.createdAt),
  updatedAt: toIso(asset.updatedAt),
});

const entityToBackgroundAsset = (entity: SyncEntity): BackgroundAsset => ({
  id: String(entity.id),
  title: String(entity.title),
  mediaType: entity.mediaType === "video" ? "video" : "image",
  contentType: String(entity.contentType),
  sizeBytes: Number(entity.sizeBytes),
  createdAt: toMillis(entity.createdAt) ?? Date.now(),
  updatedAt: toMillis(entity.updatedAt) ?? Date.now(),
});

const backgroundAssetsAdapter: FeatureAdapter = {
  key: "backgroundAssets",
  skipDeletes: true,
  extract: () =>
    useBackgroundStore.getState().assets.map(backgroundAssetToEntity),
  apply: (entities) => {
    const state = useBackgroundStore.getState();
    const currentAssets = state.backgroundSyncInitialized ? state.assets : [];
    const byId = new Map(currentAssets.map((asset) => [asset.id, asset]));

    entities.forEach((entity) => {
      if (entity.id == null) return;
      const id = String(entity.id);
      if (entity.deletedAt != null) {
        byId.delete(id);
      } else {
        byId.set(id, entityToBackgroundAsset(entity));
      }
    });

    const assets = [...byId.values()].sort((a, b) => b.createdAt - a.createdAt);
    const errorStillExists =
      state.assetErrorId === null || byId.has(state.assetErrorId);
    useBackgroundStore.setState({
      assets,
      ...(errorStillExists ? {} : { assetErrorId: null, assetError: null }),
    });
  },
  subscribe: (listener) => useBackgroundStore.subscribe(listener),
};

const backgroundSettingsAdapter: FeatureAdapter = {
  key: "backgroundSettings",
  singleton: true,
  extract: () => {
    const { activeBackgroundId, createdAt, updatedAt } =
      useBackgroundStore.getState();
    return [
      {
        activeBackgroundId,
        createdAt: toIso(createdAt),
        updatedAt: toIso(updatedAt),
      },
    ];
  },
  apply: (entities) => {
    const entity = entities[0];
    if (!entity) {
      useBackgroundStore.setState({
        activeBackgroundId: null,
        createdAt: 0,
        updatedAt: 0,
      });
      return;
    }
    const store = useBackgroundStore.getState();

    useBackgroundStore.setState({
      activeBackgroundId:
        entity.activeBackgroundId == null
          ? null
          : String(entity.activeBackgroundId),
      createdAt: toMillis(entity.createdAt) ?? store.createdAt,
      updatedAt: toMillis(entity.updatedAt) ?? store.updatedAt,
    });
  },
  subscribe: (listener) => useBackgroundStore.subscribe(listener),
};

/*-------------------------------------
| Music songs
|-------------------------------------*/

const songToEntity = (song: Song): SyncEntity => ({
  id: song.id,
  title: song.title,
  src: song.src,
  isCustom: true,
  createdAt: toIso(song.createdAt),
  updatedAt: toIso(song.updatedAt),
});

const entityToSong = (entity: SyncEntity): Song => ({
  id: String(entity.id),
  title: String(entity.title),
  src: String(entity.src),
  isRecommended: false,
  isCustom: true,
  createdAt: toMillis(entity.createdAt) ?? Date.now(),
  updatedAt: toMillis(entity.updatedAt) ?? Date.now(),
});

const musicSongsAdapter: FeatureAdapter = {
  key: "musicSongs",
  extract: () => {
    const { songs } = useMusicPlayerStore.getState();
    return songs.filter((song) => song.isCustom === true).map(songToEntity);
  },
  apply: (entities) => {
    const { songs, chosenSongId, setSongs } = useMusicPlayerStore.getState();
    const customById = new Map(
      songs
        .filter((song) => song.isCustom === true)
        .map((song) => [song.id, song]),
    );
    entities.forEach((entity) => {
      if (entity.id == null) return;
      const id = String(entity.id);
      if (entity.deletedAt != null) {
        customById.delete(id);
      } else {
        customById.set(id, entityToSong(entity));
      }
    });
    const mergedSongs = [
      ...songs.filter((song) => song.isCustom !== true),
      ...customById.values(),
    ];
    setSongs(mergedSongs);
    if (chosenSongId && !mergedSongs.some((song) => song.id === chosenSongId)) {
      useMusicPlayerStore.setState({ chosenSongId: mergedSongs[0]?.id ?? "" });
    }
  },
  subscribe: (listener) => useMusicPlayerStore.subscribe(listener),
};

/*-------------------------------------
| Registry
|-------------------------------------*/

export const syncAdapters: FeatureAdapter[] = [
  tasksAdapter,
  subtasksAdapter,
  journalEntriesAdapter,
  journalNotesAdapter,
  calendarSeriesAdapter,
  calendarSegmentsAdapter,
  calendarOccurrencesAdapter,
  sleepScheduleSettingsAdapter,
  sleepActualRecordsAdapter,
  sleepRecoveryEntriesAdapter,
  brainDumpThoughtsAdapter,
  timerSettingsAdapter,
  completedSessionsAdapter,
  trackedIntervalsAdapter,
  activeTimerAdapter,
  profileAdapter,
  musicSongsAdapter,
  themeSettingsAdapter,
  backgroundAssetsAdapter,
  backgroundSettingsAdapter,
];

export const getAdapterKeys = () => syncAdapters.map((adapter) => adapter.key);
