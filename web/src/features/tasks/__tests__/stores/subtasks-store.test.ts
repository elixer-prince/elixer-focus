import type { Subtask } from "@elixer-focus/shared/tasks";
import { useSubtasksStore } from "@/features/tasks/stores/subtasks-store";

const subtask: Subtask = {
  id: "subtask-1",
  taskId: "task-1",
  parentSubtaskId: null,
  title: "Review notes",
  isCompleted: false,
  position: 0,
  createdAt: 1_000,
  updatedAt: 1_000,
};

describe("Subtasks store persistence", () => {
  beforeEach(async () => {
    localStorage.clear();
    useSubtasksStore.setState({ subtasks: [] });
    localStorage.clear();
    await useSubtasksStore.persist.rehydrate();
  });

  it("starts with an empty list when no subtask key exists (AC-7)", async () => {
    await useSubtasksStore.persist.rehydrate();

    expect(useSubtasksStore.getState().subtasks).toEqual([]);
  });

  it("keeps subtasks in their own versioned key without changing Tasks (AC-7)", async () => {
    const taskStorage = JSON.stringify({
      state: { tasks: [{ id: "task-1", title: "Focus" }] },
      version: 5,
    });
    localStorage.setItem("tasks-storage", taskStorage);
    localStorage.setItem(
      "subtasks-storage",
      JSON.stringify({ state: { subtasks: [] }, version: 0 }),
    );
    await useSubtasksStore.persist.rehydrate();

    useSubtasksStore.getState().setSubtasks([subtask]);

    expect(useSubtasksStore.persist.getOptions()).toMatchObject({
      name: "subtasks-storage",
      version: 1,
    });
    expect(
      JSON.parse(localStorage.getItem("subtasks-storage") ?? "{}").state,
    ).toEqual({ subtasks: [subtask] });
    expect(localStorage.getItem("tasks-storage")).toBe(taskStorage);
  });
});
