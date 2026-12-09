import {
  subtasksStore,
  tasksStore,
  timerSettingsStore,
} from "../shared-stores";
import { syncAdapters } from "./sync-registry";

const tasksAdapter = syncAdapters.find((a) => a.key === "tasks")!;
const subtasksAdapter = syncAdapters.find((a) => a.key === "subtasks")!;
const timerSettingsAdapter = syncAdapters.find(
  (a) => a.key === "timerSettings",
)!;

const makeTask = (overrides: Record<string, unknown> = {}) => ({
  id: "t1",
  title: "Write tests",
  category: "work",
  isCompleted: false,
  isSelected: false,
  createdAt: 1_000,
  updatedAt: 2_000,
  ...overrides,
});

describe("sync-registry", () => {
  beforeEach(() => {
    tasksStore.setState({ tasks: [], taskHistory: [] });
    subtasksStore.getState().setSubtasks([]);
  });

  it("extracts tasks as sync entities with ISO timestamps", () => {
    tasksStore.setState({ tasks: [makeTask()] as never, taskHistory: [] });

    const [entity] = tasksAdapter.extract();

    expect(entity).toMatchObject({
      id: "t1",
      title: "Write tests",
      createdAt: new Date(1_000).toISOString(),
      updatedAt: new Date(2_000).toISOString(),
    });
  });

  it("upserts a pulled task into local state", () => {
    tasksAdapter.apply([
      {
        id: "t9",
        title: "Pulled",
        category: "work",
        isCompleted: false,
        isSelected: false,
        createdAt: new Date(1_000).toISOString(),
        updatedAt: new Date(2_000).toISOString(),
      },
    ]);

    const tasks = tasksStore.getState().tasks;
    expect(tasks).toHaveLength(1);
    expect(tasks[0]).toMatchObject({
      id: "t9",
      title: "Pulled",
      createdAt: 1_000,
    });
  });

  it("removes a local task when the pulled entity is a tombstone", () => {
    tasksStore.setState({ tasks: [makeTask()] as never, taskHistory: [] });

    tasksAdapter.apply([
      { id: "t1", deletedAt: new Date(3_000).toISOString() },
    ]);

    expect(tasksStore.getState().tasks).toHaveLength(0);
  });

  it("leaves untouched local tasks in place during a delta apply", () => {
    tasksStore.setState({
      tasks: [makeTask({ id: "keep" }), makeTask({ id: "change" })] as never,
      taskHistory: [],
    });

    tasksAdapter.apply([
      {
        id: "change",
        title: "Updated",
        category: "work",
        isCompleted: true,
        isSelected: false,
        createdAt: new Date(1_000).toISOString(),
        updatedAt: new Date(4_000).toISOString(),
      },
    ]);

    const tasks = tasksStore.getState().tasks;
    expect(tasks.map((t) => t.id).sort()).toEqual(["change", "keep"]);
    expect(tasks.find((t) => t.id === "change")?.title).toBe("Updated");
  });

  it("round trips a task through extract and apply without losing the id", () => {
    tasksStore.setState({ tasks: [makeTask()] as never, taskHistory: [] });

    const entities = tasksAdapter.extract();
    tasksStore.setState({ tasks: [], taskHistory: [] });
    tasksAdapter.apply(entities);

    expect(tasksStore.getState().tasks[0].id).toBe("t1");
  });

  it("applies subtasks and preserves a null parent subtask id", () => {
    subtasksAdapter.apply([
      {
        id: "s1",
        taskId: "t1",
        parentSubtaskId: null,
        title: "Step",
        isCompleted: false,
        position: 0,
        createdAt: new Date(1_000).toISOString(),
        updatedAt: new Date(1_000).toISOString(),
      },
    ]);

    expect(subtasksStore.getState().subtasks[0]).toMatchObject({
      id: "s1",
      parentSubtaskId: null,
    });
  });

  it("treats timer settings as a singleton and applies the first entity", () => {
    timerSettingsAdapter.apply([
      {
        focusDuration: 40,
        shortBreakDuration: 8,
        longBreakDuration: 20,
        sessionCountLimit: 5,
        attributeSessionOverrun: false,
        timerMode: "adaptive",
        adaptiveBreakRatio: 0.3,
        createdAt: new Date(1_000).toISOString(),
        updatedAt: new Date(2_000).toISOString(),
      },
    ]);

    expect(timerSettingsStore.getState()).toMatchObject({
      focusDuration: 40,
      timerMode: "adaptive",
      sessionCountLimit: 5,
    });
  });

  it("exposes the three adapter keys in order", () => {
    expect(syncAdapters.map((a) => a.key)).toEqual([
      "tasks",
      "subtasks",
      "timerSettings",
    ]);
  });
});
