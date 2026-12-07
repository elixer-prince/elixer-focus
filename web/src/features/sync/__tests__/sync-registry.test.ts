import { useTasksStore } from "@/features/tasks/stores/tasks-store";
import { useSessionStore } from "@/features/countdown-timer/stores/session-store";
import { syncAdapters } from "@/features/sync/services/sync-registry";
import type { Task } from "@elixer-focus/shared/tasks";

const tasksAdapter = syncAdapters.find((adapter) => adapter.key === "tasks")!;
const timerSettingsAdapter = syncAdapters.find(
  (adapter) => adapter.key === "timerSettings",
)!;

const makeTask = (overrides: Partial<Task> = {}): Task => ({
  id: "task-1",
  title: "Ship sync",
  category: "urgent-important",
  isCompleted: false,
  isSelected: true,
  createdAt: Date.parse("2026-12-06T00:00:00.000Z"),
  updatedAt: Date.parse("2026-12-06T01:00:00.000Z"),
  ...overrides,
});

beforeEach(() => {
  localStorage.clear();
  useTasksStore.setState({ tasks: [], taskHistory: [] });
});

describe("tasks sync adapter", () => {
  it("extracts tasks with ISO timestamps the server expects", () => {
    useTasksStore.setState({ tasks: [makeTask()] });

    const [entity] = tasksAdapter.extract();

    expect(entity).toMatchObject({
      id: "task-1",
      title: "Ship sync",
      isSelected: true,
      createdAt: "2026-12-06T00:00:00.000Z",
      updatedAt: "2026-12-06T01:00:00.000Z",
    });
  });

  it("applies merged server entities back into the store", () => {
    tasksAdapter.apply([
      {
        id: "task-2",
        title: "From server",
        category: "not-urgent-important",
        isCompleted: true,
        isSelected: false,
        createdAt: "2026-12-06T00:00:00.000Z",
        updatedAt: "2026-12-06T02:00:00.000Z",
      },
    ]);

    expect(useTasksStore.getState().tasks).toEqual([
      makeTask({
        id: "task-2",
        title: "From server",
        category: "not-urgent-important",
        isCompleted: true,
        isSelected: false,
        updatedAt: Date.parse("2026-12-06T02:00:00.000Z"),
      }),
    ]);
  });

  it("drops soft deleted entities when applying merged state", () => {
    tasksAdapter.apply([
      {
        id: "gone",
        title: "Deleted elsewhere",
        category: "uncategorised",
        isCompleted: false,
        isSelected: false,
        createdAt: "2026-12-06T00:00:00.000Z",
        updatedAt: "2026-12-06T02:00:00.000Z",
        deletedAt: "2026-12-06T03:00:00.000Z",
      },
    ]);

    expect(useTasksStore.getState().tasks).toEqual([]);
  });

  it("merges incremental deltas without dropping untouched local tasks", () => {
    useTasksStore.setState({
      tasks: [
        makeTask({ id: "keep-1", title: "Untouched local" }),
        makeTask({ id: "keep-2", title: "Also untouched" }),
      ],
    });

    tasksAdapter.apply([
      {
        id: "keep-2",
        title: "Updated on server",
        category: "urgent-important",
        isCompleted: true,
        isSelected: false,
        createdAt: "2026-12-06T00:00:00.000Z",
        updatedAt: "2026-12-06T05:00:00.000Z",
      },
      {
        id: "keep-3",
        title: "New from server",
        category: "work",
        isCompleted: false,
        isSelected: false,
        createdAt: "2026-12-06T00:00:00.000Z",
        updatedAt: "2026-12-06T05:00:00.000Z",
      },
      {
        id: "keep-1",
        deletedAt: "2026-12-06T06:00:00.000Z",
        updatedAt: "2026-12-06T06:00:00.000Z",
      },
    ]);

    const tasks = useTasksStore.getState().tasks;
    expect(tasks.map((task) => task.id)).toEqual(["keep-2", "keep-3"]);
    expect(tasks[0].title).toBe("Updated on server");
    expect(tasks[0].isCompleted).toBe(true);
  });
});

describe("timer settings sync adapter", () => {
  it("preserves server timestamps when applying merged state", () => {
    timerSettingsAdapter.apply([
      {
        focusDuration: 45,
        shortBreakDuration: 8,
        longBreakDuration: 18,
        sessionCountLimit: 5,
        attributeSessionOverrun: false,
        timerMode: "adaptive",
        adaptiveBreakRatio: 0.25,
        createdAt: "2026-12-06T00:00:00.000Z",
        updatedAt: "2026-12-06T02:00:00.000Z",
      },
    ]);

    const state = useSessionStore.getState();
    expect(state.focusDuration).toBe(45);
    expect(state.timerMode).toBe("adaptive");
    expect(state.createdAt).toBe(Date.parse("2026-12-06T00:00:00.000Z"));
    expect(state.updatedAt).toBe(Date.parse("2026-12-06T02:00:00.000Z"));

    const [entity] = timerSettingsAdapter.extract();
    expect(entity.updatedAt).toBe("2026-12-06T02:00:00.000Z");
    expect(entity.createdAt).toBe("2026-12-06T00:00:00.000Z");
  });
});
