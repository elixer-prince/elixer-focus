import Tasks from "@/app/routes/my/Tasks";
import { useTasksStore } from "@/features/tasks/stores/tasks-store";
import { useSubtasksStore } from "@/features/tasks/stores/subtasks-store";
import { act, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { move } from "@dnd-kit/helpers";
import { MemoryRouter, useLocation } from "react-router";

const mockUseSortable = vi.hoisted(() =>
  vi.fn(() => ({ ref: () => {}, isDragging: false })),
);

const mockDragDropProviderProps = vi.hoisted(() => ({
  current: null as {
    onDragStart?: (event: unknown) => void;
    onDragOver?: (event: unknown) => void;
    onDragEnd?: (event: unknown) => void;
  } | null,
}));

// Mocks

vi.mock("@/features/countdown-timer/stores/countdown-store", () => ({
  useTimerRunning: vi.fn(),
}));

vi.mock("@/hooks/usePageTitle", () => ({
  default: vi.fn(() => ({
    updatePageTitle: vi.fn(),
  })),
}));

vi.mock("@/features/tasks/stores/tasks-store", () => {
  const tasks = [
    {
      id: "1",
      title: "Task One",
      category: "uncategorised",
      isCompleted: false,
      isSelected: false,
      createdAt: 0,
    },
    {
      id: "2",
      title: "Task Two",
      category: "urgent-important",
      isCompleted: false,
      isSelected: false,
      createdAt: 0,
    },
    {
      id: "5",
      title: "Later due",
      category: "urgent-important",
      isCompleted: false,
      isSelected: false,
      createdAt: 0,
      updatedAt: 0,
      dueAt: 2_300_000_000_000,
    },
    {
      id: "6",
      title: "Tie first due",
      category: "urgent-important",
      isCompleted: false,
      isSelected: false,
      createdAt: 0,
      updatedAt: 0,
      dueAt: 2_200_000_000_000,
    },
    {
      id: "7",
      title: "Earliest due",
      category: "urgent-important",
      isCompleted: false,
      isSelected: false,
      createdAt: 0,
      updatedAt: 0,
      dueAt: 2_100_000_000_000,
    },
    {
      id: "8",
      title: "Tie second due",
      category: "urgent-important",
      isCompleted: false,
      isSelected: false,
      createdAt: 0,
      updatedAt: 0,
      dueAt: 2_200_000_000_000,
    },
    {
      id: "3",
      title: "Quiet Work",
      description: "Practice mindful focus",
      category: "not-urgent-important",
      isCompleted: false,
      isSelected: false,
      createdAt: 0,
    },
    {
      id: "4",
      title: "Archived Work",
      category: "urgent-important",
      isCompleted: true,
      isSelected: false,
      createdAt: 0,
      updatedAt: 200,
      completedAt: 200,
    },
  ];
  const setTasks = vi.fn();
  return {
    useTasksStore: {
      getState: () => ({ tasks, setTasks }),
    },
    useSetTasks: () => setTasks,
    useReorderTasks: () => setTasks,
    useTasks: () => tasks,
    useAddTask: () => vi.fn(),
    useRemoveTask: () => vi.fn(),
    useToggleTaskCompletion: () => vi.fn(),
    useUpdateTask: () => vi.fn(),
  };
});

vi.mock("@dnd-kit/react", async (importOriginal) => {
  const actual = (await importOriginal()) as Record<string, unknown>;
  const PointerSensor = {
    configure: () => PointerSensor,
  };
  return {
    ...actual,
    DragDropProvider: (props: {
      children: React.ReactNode;
      onDragStart?: (event: unknown) => void;
      onDragOver?: (event: unknown) => void;
      onDragEnd?: (event: unknown) => void;
    }) => {
      mockDragDropProviderProps.current = props;
      return props.children;
    },
    PointerSensor,
  };
});

vi.mock("@dnd-kit/dom", () => {
  const KeyboardSensor = {};
  return {
    PointerActivationConstraints: {
      Distance: class {
        constructor() {}
      },
      Delay: class {
        constructor() {}
      },
    },
    KeyboardSensor,
  };
});

vi.mock("@dnd-kit/react/sortable", async (importOriginal) => {
  const actual = (await importOriginal()) as Record<string, unknown>;
  return {
    ...actual,
    isSortable: vi.fn(() => true),
    useSortable: mockUseSortable,
  };
});

vi.mock("@dnd-kit/helpers", () => ({
  move: vi.fn((list) => {
    // Simulate moving an item within the same group
    return list;
  }),
}));

const CurrentLocation = () => {
  const { search } = useLocation();
  return <span data-testid="current-search">{search}</span>;
};

// Teardown

afterEach(() => {
  vi.clearAllMocks();
  act(() => {
    useSubtasksStore.getState().setSubtasks([]);
  });
});

// Test Suite

describe("Tasks page", () => {
  it("should render all five task columns", () => {
    render(
      <MemoryRouter>
        <Tasks />
      </MemoryRouter>,
    );

    const columns = screen.getAllByRole("article");
    expect(columns).toHaveLength(5);
  });

  it("should render the uncategorised column", () => {
    render(
      <MemoryRouter>
        <Tasks />
      </MemoryRouter>,
    );

    expect(screen.getByText(/uncategorised/i)).toBeInTheDocument();
  });

  it("should render the urgent and important column", () => {
    render(
      <MemoryRouter>
        <Tasks />
      </MemoryRouter>,
    );

    expect(screen.getByText(/urgent and important/i)).toBeInTheDocument();
  });

  it("should render the not urgent but important column", () => {
    render(
      <MemoryRouter>
        <Tasks />
      </MemoryRouter>,
    );

    expect(screen.getByText(/not urgent but important/i)).toBeInTheDocument();
  });

  it("should render the urgent but not important column", () => {
    render(
      <MemoryRouter>
        <Tasks />
      </MemoryRouter>,
    );

    expect(screen.getByText(/urgent but not important/i)).toBeInTheDocument();
  });

  it("should render the not urgent nor important column", () => {
    render(
      <MemoryRouter>
        <Tasks />
      </MemoryRouter>,
    );

    expect(screen.getByText(/not urgent nor important/i)).toBeInTheDocument();
  });

  it("should render tasks from the store", () => {
    render(
      <MemoryRouter>
        <Tasks />
      </MemoryRouter>,
    );

    expect(screen.getByText("Task One")).toBeInTheDocument();
    expect(screen.getByText("Task Two")).toBeInTheDocument();
  });

  it("sorts filtered tasks by due date without changing their manual order", async () => {
    const user = userEvent.setup();
    render(
      <MemoryRouter>
        <Tasks />
      </MemoryRouter>,
    );

    const urgentColumn = screen.getByText("Task Two").closest("article");
    const getUrgentTaskIds = () =>
      Array.from(
        urgentColumn?.querySelectorAll<HTMLLIElement>("li[data-task-id]") ?? [],
      ).map((task) => task.dataset.taskId);
    const sortControl = screen.getByRole("combobox", { name: /sort tasks/i });

    expect(sortControl).toHaveValue("manual");
    expect(getUrgentTaskIds()).toEqual(["2", "5", "6", "7", "8"]);

    await user.selectOptions(sortControl, "due-date");

    expect(getUrgentTaskIds()).toEqual(["7", "6", "8", "5", "2"]);
    expect(mockUseSortable).toHaveBeenCalledWith(
      expect.objectContaining({ disabled: true }),
    );
    expect(useTasksStore.getState().setTasks).not.toHaveBeenCalled();

    const searchInput = screen.getByRole("searchbox", {
      name: /search tasks/i,
    });
    await user.type(searchInput, "due");
    expect(getUrgentTaskIds()).toEqual(["7", "6", "8", "5"]);

    await user.clear(searchInput);
    mockUseSortable.mockClear();
    await user.selectOptions(sortControl, "manual");

    expect(getUrgentTaskIds()).toEqual(["2", "5", "6", "7", "8"]);
    expect(mockUseSortable).toHaveBeenCalledWith(
      expect.objectContaining({ disabled: false }),
    );
    expect(useTasksStore.getState().tasks.map(({ id }) => id)).toEqual([
      "1",
      "2",
      "5",
      "6",
      "7",
      "8",
      "3",
      "4",
    ]);
  });

  it("resets the temporary due date sort when the Tasks page is reopened", async () => {
    const user = userEvent.setup();
    const { unmount } = render(
      <MemoryRouter>
        <Tasks />
      </MemoryRouter>,
    );

    await user.selectOptions(
      screen.getByRole("combobox", { name: /sort tasks/i }),
      "due-date",
    );
    unmount();

    render(
      <MemoryRouter>
        <Tasks />
      </MemoryRouter>,
    );

    expect(screen.getByRole("combobox", { name: /sort tasks/i })).toHaveValue(
      "manual",
    );
  });

  it("should only show tasks in their matching category column", () => {
    render(
      <MemoryRouter>
        <Tasks />
      </MemoryRouter>,
    );

    // Task One is uncategorised, Task Two is urgent-important
    // Verify each task appears in its expected column
    const columns = screen.getAllByRole("article");
    const uncategorisedColumn = columns.find((col) =>
      within(col).queryByText(/uncategorised/i),
    );
    const urgentImportantColumn = columns.find((col) =>
      within(col).queryByText(/urgent and important/i),
    );

    expect(uncategorisedColumn).not.toBeNull();
    expect(urgentImportantColumn).not.toBeNull();

    expect(
      within(uncategorisedColumn!).getByText("Task One"),
    ).toBeInTheDocument();
    expect(
      within(urgentImportantColumn!).getByText("Task Two"),
    ).toBeInTheDocument();
  });

  it("AC-3 and AC-4: keeps completed tasks in a collapsed archive outside active search", async () => {
    const user = userEvent.setup();
    render(
      <MemoryRouter>
        <Tasks />
      </MemoryRouter>,
    );

    const archiveButton = screen.getByRole("button", {
      name: /completed tasks/i,
    });
    expect(archiveButton).toHaveAttribute("aria-expanded", "false");
    expect(
      screen.queryByRole("checkbox", { name: "Reopen Archived Work" }),
    ).not.toBeInTheDocument();

    await user.click(archiveButton);
    expect(archiveButton).toHaveAttribute("aria-expanded", "true");
    expect(screen.getByText("Archived Work")).toBeInTheDocument();

    await user.type(
      screen.getByRole("searchbox", { name: /search tasks/i }),
      "mindful",
    );

    expect(screen.getByText("Archived Work")).toBeInTheDocument();
    expect(screen.queryByText("Task One")).not.toBeInTheDocument();
    expect(screen.queryByText("Task Two")).not.toBeInTheDocument();
  });

  it("filters tasks by title or description across the matrix", async () => {
    const user = userEvent.setup();
    render(
      <MemoryRouter>
        <Tasks />
        <CurrentLocation />
      </MemoryRouter>,
    );

    await user.type(
      screen.getByRole("searchbox", { name: /search tasks/i }),
      "mindful",
    );

    expect(screen.getByText("Quiet Work")).toBeInTheDocument();
    expect(screen.queryByText("Task One")).not.toBeInTheDocument();
    expect(screen.queryByText("Task Two")).not.toBeInTheDocument();
    expect(screen.getByTestId("current-search")).toHaveTextContent(
      "?taskSearch=mindful",
    );
  });

  it("includes tasks whose subtasks match the search query", async () => {
    const user = userEvent.setup();
    act(() => {
      useSubtasksStore.getState().setSubtasks([
        {
          id: "sub-1",
          taskId: "1",
          parentSubtaskId: null,
          title: "Buy groceries",
          isCompleted: false,
          position: 0,
          createdAt: 0,
          updatedAt: 0,
        },
      ]);
    });
    render(
      <MemoryRouter>
        <Tasks />
      </MemoryRouter>,
    );

    await user.type(
      screen.getByRole("searchbox", { name: /search tasks/i }),
      "groceries",
    );

    expect(screen.getByText("Task One")).toBeInTheDocument();
    expect(screen.queryByText("Task Two")).not.toBeInTheDocument();
    expect(screen.queryByText("Quiet Work")).not.toBeInTheDocument();
  });

  it("shows a message when no tasks match the search", async () => {
    const user = userEvent.setup();
    render(
      <MemoryRouter>
        <Tasks />
      </MemoryRouter>,
    );

    await user.type(
      screen.getByRole("searchbox", { name: /search tasks/i }),
      "missing task",
    );

    expect(
      screen.getByText("No tasks match “missing task”."),
    ).toBeInTheDocument();
  });

  it("ignores a stray drag over that arrives after a canceled drag ends", () => {
    render(
      <MemoryRouter>
        <Tasks />
      </MemoryRouter>,
    );

    const { onDragStart, onDragOver, onDragEnd } =
      mockDragDropProviderProps.current!;
    const uncategorisedColumn = screen
      .getAllByRole("article")
      .find((column) => within(column).queryByText(/uncategorised/i))!;
    const urgentColumn = screen
      .getAllByRole("article")
      .find((column) => within(column).queryByText(/urgent and important/i))!;

    // Simulate a drag that moves Task One into the urgent and important
    // column, then cancel it, then receive one more late drag over event.
    const moveMock = vi.mocked(move);
    moveMock.mockImplementation(((
      grouped: Record<string, Array<{ id: string }>>,
    ) => ({
      ...grouped,
      "urgent-important": [
        ...grouped["urgent-important"],
        grouped.uncategorised[0],
      ],
      uncategorised: grouped.uncategorised.slice(1),
    })) as unknown as typeof move);

    try {
      act(() => onDragStart?.({}));
      act(() =>
        onDragOver?.({
          operation: {
            source: { id: "1", type: "task", index: 0 },
            target: { id: "urgent-important", type: "column", index: 0 },
          },
        }),
      );
      expect(within(urgentColumn).getByText("Task One")).toBeInTheDocument();

      act(() =>
        onDragEnd?.({
          canceled: true,
          operation: {
            source: { id: "1", type: "task", index: 0 },
            target: { id: "urgent-important", type: "column", index: 0 },
          },
        }),
      );
      expect(
        within(uncategorisedColumn).getByText("Task One"),
      ).toBeInTheDocument();

      act(() =>
        onDragOver?.({
          operation: {
            source: { id: "1", type: "task", index: 0 },
            target: { id: "urgent-important", type: "column", index: 0 },
          },
        }),
      );
      expect(
        within(uncategorisedColumn).getByText("Task One"),
      ).toBeInTheDocument();
      expect(
        within(urgentColumn).queryByText("Task One"),
      ).not.toBeInTheDocument();
    } finally {
      moveMock.mockImplementation(((list: unknown) => list) as never);
    }
  });
});
