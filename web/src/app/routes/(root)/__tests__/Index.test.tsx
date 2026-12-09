import HomeRoute from "@/app/routes/(root)/Index";
import { act, render, screen } from "@testing-library/react";
import { move } from "@dnd-kit/helpers";
import { MemoryRouter } from "react-router";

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

vi.mock("@/features/countdown-timer/components/Index", () => ({
  default: () => <div data-testid="countdown-timer" />,
}));

vi.mock("@/features/countdown-timer/stores/countdown-store", () => ({
  useTimerRunning: vi.fn(() => false),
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
      title: "Urgent Task",
      category: "urgent-important",
      isCompleted: false,
      isSelected: false,
      createdAt: 0,
    },
    {
      id: "2",
      title: "Loose Task",
      category: "uncategorised",
      isCompleted: false,
      isSelected: false,
      createdAt: 0,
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
  move: vi.fn((list) => list),
}));

// Teardown

afterEach(() => {
  vi.clearAllMocks();
});

// Test Suite

describe("Home page", () => {
  it("shows only the highest priority category column", () => {
    render(
      <MemoryRouter>
        <HomeRoute />
      </MemoryRouter>,
    );

    expect(screen.getByText("Urgent Task")).toBeInTheDocument();
    expect(screen.queryByText("Loose Task")).not.toBeInTheDocument();
  });

  it("ignores a stray drag over that arrives after a canceled drag ends", () => {
    render(
      <MemoryRouter>
        <HomeRoute />
      </MemoryRouter>,
    );

    const { onDragStart, onDragOver, onDragEnd } =
      mockDragDropProviderProps.current!;

    // Simulate a drag that moves Loose Task into the urgent and important
    // preview, then cancel it, then receive one more late drag over event.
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
            source: { id: "2", type: "task", index: 0 },
            target: { id: "urgent-important", type: "column", index: 0 },
          },
        }),
      );
      expect(screen.getByText("Loose Task")).toBeInTheDocument();

      act(() =>
        onDragEnd?.({
          canceled: true,
          operation: {
            source: { id: "2", type: "task", index: 0 },
            target: { id: "urgent-important", type: "column", index: 0 },
          },
        }),
      );
      expect(screen.queryByText("Loose Task")).not.toBeInTheDocument();

      act(() =>
        onDragOver?.({
          operation: {
            source: { id: "2", type: "task", index: 0 },
            target: { id: "urgent-important", type: "column", index: 0 },
          },
        }),
      );
      expect(screen.queryByText("Loose Task")).not.toBeInTheDocument();
      expect(screen.getByText("Urgent Task")).toBeInTheDocument();
    } finally {
      moveMock.mockImplementation(((list: unknown) => list) as never);
    }
  });
});
