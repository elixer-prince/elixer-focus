import TaskDrawer from "@/features/tasks/components/TaskDrawer/Index";
import {
  act,
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { useState } from "react";

const storeMocks = vi.hoisted(() => ({
  tasks: [] as Array<Record<string, unknown>>,
  subtasks: [] as Array<Record<string, unknown>>,
  addTask: vi.fn(),
  reorderTasks: vi.fn(),
  reorderSubtasks: vi.fn(),
  toggleTaskCompletion: vi.fn(),
  updateTask: vi.fn(),
  removeTask: vi.fn(),
  addSubtask: vi.fn(),
  updateSubtask: vi.fn(),
  toggleSubtaskCompletion: vi.fn(),
  removeSubtask: vi.fn(),
}));

const dragDropProviderMocks = vi.hoisted(() => ({
  onDragEnd: undefined as unknown,
}));

const mockUseSortable = vi.hoisted(() =>
  vi.fn(() => ({
    ref: vi.fn(),
    handleRef: vi.fn(),
    isDragging: false,
  })),
);

vi.mock("@/stores", () => ({
  useAddTask: () => storeMocks.addTask,
  useReorderTasks: () => storeMocks.reorderTasks,
  useReorderSubtasks: () => storeMocks.reorderSubtasks,
  useSubtasks: () => storeMocks.subtasks,
  useTasks: () => storeMocks.tasks,
  useTasksStore: { getState: () => ({ tasks: storeMocks.tasks }) },
  useSubtaskCount: (taskId: string) =>
    storeMocks.subtasks.filter((subtask) => subtask.taskId === taskId).length,
  useSubtaskCoordinatorSupport: () => true,
  useToggleTaskCompletion: () => storeMocks.toggleTaskCompletion,
  useUpdateTask: () => storeMocks.updateTask,
  useRemoveTask: () => storeMocks.removeTask,
  useAddSubtask: () => storeMocks.addSubtask,
  useUpdateSubtask: () => storeMocks.updateSubtask,
  useToggleSubtaskCompletion: () => storeMocks.toggleSubtaskCompletion,
  useRemoveSubtask: () => storeMocks.removeSubtask,
}));

vi.mock("@dnd-kit/react", () => ({
  DragDropProvider: ({
    children,
    onDragEnd,
  }: {
    children: unknown;
    onDragEnd: unknown;
  }) => {
    dragDropProviderMocks.onDragEnd = onDragEnd;
    return children;
  },
  PointerSensor: { configure: vi.fn(() => ({})) },
}));

vi.mock("@dnd-kit/dom", () => ({
  KeyboardSensor: {},
  PointerActivationConstraints: {
    Distance: class {},
    Delay: class {},
  },
}));

vi.mock("@dnd-kit/react/sortable", () => ({
  isSortable: vi.fn(() => true),
  useSortable: mockUseSortable,
}));

vi.mock("@dnd-kit/helpers", () => ({
  move: vi.fn((items) => items),
}));

const makeTask = (
  id: string,
  title: string,
  category: string,
  extra: Record<string, unknown> = {},
) => ({
  id,
  title,
  category,
  isCompleted: false,
  isSelected: false,
  createdAt: 100,
  updatedAt: 100,
  defaultDurationMinutes: 25,
  ...extra,
});

const makeSubtask = (
  id: string,
  taskId: string,
  parentSubtaskId: string | null,
  title: string,
  position: number,
) => ({
  id,
  taskId,
  parentSubtaskId,
  title,
  isCompleted: false,
  position,
  createdAt: 100,
  updatedAt: 100,
});

const renderDrawer = (onClose = vi.fn()) => {
  const view = render(<TaskDrawer isOpen onClose={onClose} />);
  return { ...view, onClose };
};

const prepareDirectSubtaskSiblings = () => {
  storeMocks.subtasks = [
    makeSubtask("child", "urgent", null, "First child", 0),
    makeSubtask("second-child", "urgent", null, "Second child", 1),
    makeSubtask("grandchild", "urgent", "child", "Grandchild", 0),
  ];
};

const getDirectSubtaskTitles = () => {
  const list = screen
    .getByRole("region", { name: "Subtasks for Urgent Task" })
    .querySelector("ul");

  return Array.from(
    list?.querySelectorAll<HTMLButtonElement>(
      ':scope > li button[title="Edit subtask"]',
    ) ?? [],
  ).map((button) => button.textContent?.trim() ?? "");
};

const dispatchSubtaskDragEnd = (canceled: boolean) => {
  const onDragEnd = dragDropProviderMocks.onDragEnd as
    | ((event: unknown) => void)
    | undefined;
  if (!onDragEnd) throw new Error("DragDropProvider did not capture onDragEnd");

  act(() =>
    onDragEnd({
      operation: {
        source: { id: "subtask-second-child", type: "subtask", index: 1 },
        target: { id: "subtask-child", type: "subtask", index: 0 },
      },
      canceled,
    }),
  );
};

beforeEach(() => {
  dragDropProviderMocks.onDragEnd = undefined;
  storeMocks.tasks = [
    makeTask("urgent", "Urgent Task", "urgent-important", {
      description: "Urgent notes",
      dueAt: 500,
    }),
    makeTask("later", "Later Task", "not-urgent-important"),
    makeTask("uncat", "Uncategorised Task", "uncategorised"),
    makeTask("completed", "Archived Task", "urgent-important", {
      isCompleted: true,
      completedAt: 200,
    }),
    makeTask("completed-uncat", "Archived Uncategorised", "uncategorised", {
      isCompleted: true,
      completedAt: 200,
    }),
  ];
  storeMocks.subtasks = [
    makeSubtask("child", "urgent", null, "First child", 0),
    makeSubtask("grandchild", "urgent", "child", "Grandchild", 0),
    makeSubtask("needle", "later", null, "Needle in nested work", 0),
  ];
  storeMocks.addTask.mockResolvedValue({ success: true });
  storeMocks.reorderTasks.mockResolvedValue({ success: true });
  storeMocks.reorderSubtasks.mockResolvedValue({ success: true });
  storeMocks.toggleTaskCompletion.mockResolvedValue({ success: true });
  storeMocks.updateTask.mockResolvedValue({ success: true });
  storeMocks.removeTask.mockResolvedValue({ success: true });
  storeMocks.addSubtask.mockResolvedValue({ success: true });
  storeMocks.updateSubtask.mockResolvedValue({ success: true });
  storeMocks.toggleSubtaskCompletion.mockResolvedValue({ success: true });
  storeMocks.removeSubtask.mockResolvedValue({ success: true });
  storeMocks.toggleTaskCompletion.mockImplementation(
    async (taskId, isCompleted) => {
      storeMocks.tasks = storeMocks.tasks.map((task) =>
        task.id === taskId ? { ...task, isCompleted } : task,
      );
      return { success: true };
    },
  );
});

afterEach(() => {
  vi.clearAllMocks();
});

describe("TaskDrawer", () => {
  it("shows all categories and starts on the highest priority active category", () => {
    renderDrawer();

    expect(screen.getByRole("dialog", { name: "Tasks" })).toBeInTheDocument();
    expect(screen.getAllByRole("tab")).toHaveLength(5);
    expect(
      screen.getByRole("tab", { name: "Urgent and Important" }),
    ).toHaveAttribute("aria-selected", "true");
    expect(screen.getByText("Urgent Task")).toBeInTheDocument();
    expect(screen.queryByText("Later Task")).not.toBeInTheDocument();
    expect(
      screen.queryByRole("region", { name: "Subtasks for Urgent Task" }),
    ).not.toBeInTheDocument();
  });

  it("moves between category tabs with the keyboard", async () => {
    const user = userEvent.setup();
    renderDrawer();
    const selectedTab = screen.getByRole("tab", {
      name: "Urgent and Important",
    });
    selectedTab.focus();

    await user.keyboard("{ArrowRight}");

    const nextTab = screen.getByRole("tab", {
      name: "Not Urgent but Important",
    });
    expect(nextTab).toHaveAttribute("aria-selected", "true");
    expect(nextTab).toHaveFocus();
  });

  it("creates a Task in the selected category", async () => {
    const user = userEvent.setup();
    renderDrawer();

    await user.click(screen.getByRole("tab", { name: "Uncategorised" }));
    await user.type(
      screen.getByRole("textbox", { name: "New task title" }),
      "New note",
    );
    await user.click(screen.getByRole("button", { name: "Add task" }));

    expect(storeMocks.addTask).toHaveBeenCalledWith(
      "New note",
      undefined,
      "uncategorised",
    );
  });

  it("searches across categories and leaves the selected archive unfiltered", async () => {
    renderDrawer();
    const searchInput = screen.getByRole("searchbox", { name: "Search tasks" });

    fireEvent.change(searchInput, { target: { value: "Urgent notes" } });
    expect(screen.getByText("Urgent Task")).toBeInTheDocument();
    fireEvent.change(searchInput, { target: { value: "Later Task" } });
    expect(screen.getByText("Later Task")).toBeInTheDocument();
    fireEvent.change(searchInput, { target: { value: "needle" } });

    expect(screen.getByRole("status")).toHaveTextContent(
      "Active Task results include all categories.",
    );
    expect(screen.getByText("Later Task")).toBeInTheDocument();
    expect(
      screen.getByRole("heading", { name: "Not Urgent but Important" }),
    ).toBeInTheDocument();
    expect(screen.queryByText("Urgent Task")).not.toBeInTheDocument();

    const archiveButton = screen.getByRole("button", {
      name: /completed tasks/i,
    });
    expect(archiveButton).toHaveAttribute("aria-expanded", "false");
    fireEvent.click(archiveButton);
    expect(screen.getByText("Archived Task")).toBeInTheDocument();
    expect(
      screen.queryByText("Archived Uncategorised"),
    ).not.toBeInTheDocument();
  });

  it("shows helpful empty states when the selected category has no Tasks or archive", async () => {
    const user = userEvent.setup();
    storeMocks.tasks = [];
    storeMocks.subtasks = [];
    renderDrawer();

    expect(screen.getByText("No tasks in this category.")).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: /completed tasks/i }));
    expect(screen.getByText("No completed tasks.")).toBeInTheDocument();
  });

  it("sorts within a category without changing saved order and disables dragging", async () => {
    const user = userEvent.setup();
    storeMocks.tasks = [
      makeTask("later-due", "Later due", "urgent-important", { dueAt: 900 }),
      makeTask("soon-due", "Soon due", "urgent-important", { dueAt: 300 }),
    ];
    const savedOrder = storeMocks.tasks.map((task) => task.id);
    renderDrawer();

    const getTaskIds = () =>
      Array.from(
        document.querySelectorAll<HTMLLIElement>(
          'li[data-task-surface="drawer"]',
        ),
      ).map((task) => task.dataset.taskId);
    expect(getTaskIds()).toEqual(savedOrder);

    mockUseSortable.mockClear();
    await user.selectOptions(
      screen.getByRole("combobox", { name: "Sort tasks" }),
      "due-date",
    );

    expect(getTaskIds()).toEqual(["soon-due", "later-due"]);
    expect(mockUseSortable).toHaveBeenCalledWith(
      expect.objectContaining({ disabled: true }),
    );
    expect(storeMocks.tasks.map((task) => task.id)).toEqual(savedOrder);
    expect(storeMocks.reorderTasks).not.toHaveBeenCalled();
  });

  it.each([
    "not-urgent-important",
    "urgent-not-important",
    "not-urgent-not-important",
    "uncategorised",
  ])(
    "moves an active Task to the end of the %s category order",
    async (category) => {
      const user = userEvent.setup();
      renderDrawer();

      await user.selectOptions(
        screen.getByRole("combobox", { name: "Move Urgent Task to category" }),
        category,
      );

      const [reorderedTasks] = storeMocks.reorderTasks.mock.calls[0];
      const destinationTasks = reorderedTasks.filter(
        (task: { category: string; isCompleted: boolean }) =>
          task.category === category && !task.isCompleted,
      );
      expect(destinationTasks.at(-1)).toMatchObject({
        id: "urgent",
        category,
        description: "Urgent notes",
        dueAt: 500,
        isCompleted: false,
      });
    },
  );

  it("does not show a category move as saved when its coordinator write fails", async () => {
    const user = userEvent.setup();
    storeMocks.reorderTasks.mockResolvedValue({ success: false });
    renderDrawer();

    const categorySelect = screen.getByRole("combobox", {
      name: "Move Urgent Task to category",
    });
    await user.selectOptions(categorySelect, "uncategorised");

    expect(categorySelect).toHaveValue("urgent-important");
  });

  it("reopens archived Tasks through the existing completion action", async () => {
    const user = userEvent.setup();
    renderDrawer();
    await user.click(screen.getByRole("button", { name: /completed tasks/i }));
    await user.click(
      screen.getByRole("checkbox", { name: "Reopen Archived Task" }),
    );

    expect(storeMocks.toggleTaskCompletion).toHaveBeenCalledWith(
      "completed",
      false,
    );
  });

  it("returns focus to a Task after reopening it from the archive", async () => {
    const user = userEvent.setup();
    const { onClose, rerender } = renderDrawer();
    await user.click(screen.getByRole("button", { name: /completed tasks/i }));
    const reopenCheckbox = screen.getByRole("checkbox", {
      name: "Reopen Archived Task",
    });
    reopenCheckbox.focus();
    await user.click(reopenCheckbox);

    rerender(<TaskDrawer isOpen onClose={onClose} />);

    await waitFor(() =>
      expect(screen.getByText("Archived Task").closest("li")).toHaveFocus(),
    );
  });

  it("moves focus to the next active Task after completing a focused row", async () => {
    const user = userEvent.setup();
    storeMocks.tasks = [
      makeTask("first", "First Task", "urgent-important"),
      makeTask("second", "Second Task", "urgent-important"),
    ];
    renderDrawer();
    const firstCheckbox = screen.getByRole("checkbox", {
      name: "Complete First Task",
    });
    const secondTask = screen.getByText("Second Task").closest("li");
    firstCheckbox.focus();
    expect(firstCheckbox).toHaveFocus();

    await user.click(firstCheckbox);
    expect(storeMocks.toggleTaskCompletion).toHaveBeenCalledWith("first", true);
    await waitFor(() => expect(secondTask).toHaveFocus(), { timeout: 1000 });
  });

  it("keeps the final search match mounted until its completion transition ends", async () => {
    const user = userEvent.setup();
    storeMocks.tasks = [makeTask("solo", "Solo Task", "urgent-important")];
    renderDrawer();
    const searchInput = screen.getByRole("searchbox", { name: "Search tasks" });
    fireEvent.change(searchInput, { target: { value: "Solo" } });
    const checkbox = screen.getByRole("checkbox", {
      name: "Complete Solo Task",
    });
    checkbox.focus();

    await user.click(checkbox);
    expect(storeMocks.toggleTaskCompletion).toHaveBeenCalledWith("solo", true);
    await waitFor(() =>
      expect(document.querySelector('[data-task-id="solo"]')).toHaveClass(
        "opacity-0",
      ),
    );

    await waitFor(
      () =>
        expect(screen.getByText("No tasks match “Solo”.")).toBeInTheDocument(),
      { timeout: 1000 },
    );
    expect(searchInput).toHaveFocus();
  });

  it("navigates one Subtask level at a time and shows direct child progress", async () => {
    const user = userEvent.setup();
    renderDrawer();

    await user.click(
      screen.getByRole("button", { name: "Open subtasks for Urgent Task" }),
    );
    expect(screen.getByText("First child")).toBeInTheDocument();
    expect(screen.queryByText("Grandchild")).not.toBeInTheDocument();
    expect(screen.getByRole("status")).toHaveTextContent(
      "0 of 1 direct subtasks complete",
    );

    await user.click(
      screen.getByRole("button", { name: "Open subtasks for First child" }),
    );
    expect(screen.getByText("Grandchild")).toBeInTheDocument();
    expect(
      screen.getByRole("heading", { name: "Subtasks for First child" }),
    ).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: "Back" }));
    expect(screen.getByText("First child")).toBeInTheDocument();
    expect(screen.queryByText("Grandchild")).not.toBeInTheDocument();
  });

  it("dispatches a direct sibling Subtask reorder with converted IDs and direction", async () => {
    const user = userEvent.setup();
    prepareDirectSubtaskSiblings();
    renderDrawer();

    await user.click(
      screen.getByRole("button", { name: "Open subtasks for Urgent Task" }),
    );

    expect(getDirectSubtaskTitles()).toEqual(["First child", "Second child"]);
    dispatchSubtaskDragEnd(false);

    expect(storeMocks.reorderSubtasks).toHaveBeenCalledWith(
      "second-child",
      "child",
      true,
    );
  });

  it("keeps direct sibling Subtasks in place when a drag is canceled", async () => {
    const user = userEvent.setup();
    prepareDirectSubtaskSiblings();
    renderDrawer();

    await user.click(
      screen.getByRole("button", { name: "Open subtasks for Urgent Task" }),
    );

    const orderBeforeDrag = getDirectSubtaskTitles();
    expect(orderBeforeDrag).toEqual(["First child", "Second child"]);
    dispatchSubtaskDragEnd(true);

    expect(storeMocks.reorderSubtasks).not.toHaveBeenCalled();
    expect(getDirectSubtaskTitles()).toEqual(orderBeforeDrag);
  });

  it("clears search and sorting when closed, then opens at the current priority category", async () => {
    const { onClose, rerender } = renderDrawer();

    fireEvent.change(screen.getByRole("searchbox", { name: "Search tasks" }), {
      target: { value: "needle" },
    });
    fireEvent.change(screen.getByRole("combobox", { name: "Sort tasks" }), {
      target: { value: "due-date" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Close tasks" }));
    expect(onClose).toHaveBeenCalledOnce();

    rerender(<TaskDrawer isOpen={false} onClose={onClose} />);
    rerender(<TaskDrawer isOpen onClose={onClose} />);

    expect(screen.getByRole("searchbox", { name: "Search tasks" })).toHaveValue(
      "",
    );
    expect(screen.getByRole("combobox", { name: "Sort tasks" })).toHaveValue(
      "manual",
    );
    expect(
      screen.getByRole("tab", { name: "Urgent and Important" }),
    ).toHaveAttribute("aria-selected", "true");
  });

  it("shows an empty parent message with its child creation control", async () => {
    const user = userEvent.setup();
    storeMocks.tasks.push(
      makeTask("empty", "Empty Parent", "urgent-important"),
    );
    const { rerender } = renderDrawer();

    await user.click(
      screen.getByRole("button", { name: "Open subtasks for Empty Parent" }),
    );

    expect(screen.getByText("No subtasks yet.")).toBeInTheDocument();
    expect(
      screen.getByRole("textbox", {
        name: "Add a subtask to Empty Parent in Empty Parent",
      }),
    ).toBeInTheDocument();

    rerender(<TaskDrawer isOpen={false} onClose={vi.fn()} />);
  });

  it("closes on Escape and backdrop activation", () => {
    const onClose = vi.fn();
    renderDrawer(onClose);
    const dialog = screen.getByRole("dialog", { name: "Tasks" });

    fireEvent(
      dialog,
      new Event("cancel", { bubbles: false, cancelable: true }),
    );
    fireEvent.click(dialog);

    expect(onClose).toHaveBeenCalledTimes(2);
  });

  it("returns focus to the control that opened it", async () => {
    const user = userEvent.setup();
    const DrawerHarness = () => {
      const [isOpen, setIsOpen] = useState(false);
      return (
        <>
          <button type="button" onClick={() => setIsOpen(true)}>
            Open task drawer
          </button>
          <TaskDrawer isOpen={isOpen} onClose={() => setIsOpen(false)} />
        </>
      );
    };

    render(<DrawerHarness />);
    const trigger = screen.getByRole("button", { name: "Open task drawer" });
    await user.click(trigger);
    expect(
      screen.getByRole("tab", { name: "Urgent and Important" }),
    ).toHaveFocus();
    await user.click(screen.getByRole("button", { name: "Close tasks" }));

    expect(trigger).toHaveFocus();
  });

  it("returns to the root view when a parent Task disappears", async () => {
    const user = userEvent.setup();
    const { rerender, onClose } = renderDrawer();
    await user.click(
      screen.getByRole("button", { name: "Open subtasks for Urgent Task" }),
    );

    storeMocks.tasks = storeMocks.tasks.filter((task) => task.id !== "urgent");
    rerender(<TaskDrawer isOpen onClose={onClose} />);

    expect(
      screen.getByRole("tablist", { name: "Task categories" }),
    ).toBeVisible();
    expect(screen.queryByText("First child")).not.toBeInTheDocument();
  });
});
