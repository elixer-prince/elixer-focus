import { tasksStore, subtasksStore } from "../shared-stores";
import { timerSettingsStore } from "../shared-stores";
import type { Task, Subtask } from "@elixer-focus/shared/tasks";
import type { TimerSettings } from "@elixer-focus/shared/timer";
import type { SyncEntity } from "./sync-api";

export type FeatureAdapter = {
  key: string;
  singleton?: boolean;
  extract: () => SyncEntity[];
  apply: (entities: SyncEntity[]) => void;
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
  extract: () => tasksStore.getState().tasks.map(taskToEntity),
  apply: (entities) => {
    const store = tasksStore.getState();
    tasksStore.setState({
      tasks: mergeSyncedEntities(store.tasks, entities, entityToTask),
    });
  },
  subscribe: (listener) => tasksStore.subscribe(listener),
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
  extract: () => subtasksStore.getState().subtasks.map(subtaskToEntity),
  apply: (entities) => {
    const store = subtasksStore.getState();
    store.setSubtasks(
      mergeSyncedEntities(store.subtasks, entities, entityToSubtask),
    );
  },
  subscribe: (listener) => subtasksStore.subscribe(listener),
};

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
    const store = timerSettingsStore.getState();
    return [timerSettingsToEntity(store)];
  },
  apply: (entities) => {
    if (!entities[0]) return;
    timerSettingsStore.setState(entityToTimerSettings(entities[0]));
  },
  subscribe: (listener) => timerSettingsStore.subscribe(listener),
};

export const syncAdapters: FeatureAdapter[] = [
  tasksAdapter,
  subtasksAdapter,
  timerSettingsAdapter,
];

export const getAdapterKeys = () => syncAdapters.map((adapter) => adapter.key);
