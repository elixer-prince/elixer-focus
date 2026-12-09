import { Button, Input } from "@/components/ui";
import TaskList from "@/features/tasks/components/Column/TaskList";
import TaskArchive from "@/features/tasks/components/TaskArchive";
import SubtaskChecklist from "@/features/tasks/components/Task/SubtaskChecklist";
import {
  getActiveTasks,
  getCompletedTaskGroups,
  getHighestPriorityActiveCategory,
  mergeActiveTaskOrder,
  TASK_CATEGORY_LABELS,
  TASK_CATEGORY_ORDER,
} from "@/features/tasks/utils/task-archive";
import { filterTasksByQuery } from "@/features/tasks/utils/task-search";
import {
  sortTasksByDueAt,
  type TaskSortMode,
} from "@/features/tasks/utils/task-due-date";
import type {
  Task as TaskData,
  TaskCategory,
} from "@/features/tasks/types/task";
import {
  useAddTask,
  useReorderSubtasks,
  useReorderTasks,
  useSubtasks,
  useTasks,
  useTasksStore,
} from "@/stores";
import { move } from "@dnd-kit/helpers";
import { DragDropProvider, PointerSensor } from "@dnd-kit/react";
import { isSortable } from "@dnd-kit/react/sortable";
import {
  KeyboardSensor,
  PointerActivationConstraints,
  type DragEndEvent,
  type DragOverEvent,
} from "@dnd-kit/dom";
import {
  useCallback,
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
} from "react";
import { MdArrowBack, MdClose } from "react-icons/md";
import "./task-drawer.css";

type GroupedTasks = Record<TaskCategory, TaskData[]>;

const groupByCategory = (tasks: TaskData[]): GroupedTasks => {
  const grouped: GroupedTasks = {
    "urgent-important": [],
    "not-urgent-important": [],
    "urgent-not-important": [],
    "not-urgent-not-important": [],
    uncategorised: [],
  };
  for (const task of tasks) grouped[task.category].push(task);
  return grouped;
};

interface TaskDrawerProps {
  isOpen: boolean;
  onClose: () => void;
}

const TaskDrawer = ({ isOpen, onClose }: TaskDrawerProps) => {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const taskFocusScopeRef = useRef<HTMLDivElement>(null);
  const tabRefs = useRef<Array<HTMLButtonElement | null>>([]);
  const previousFocusRef = useRef<HTMLElement | null>(null);
  const wasOpenRef = useRef(false);
  const newTaskInputId = useId();
  const tasks = useTasks();
  const subtasks = useSubtasks();
  const addTask = useAddTask();
  const reorderTasks = useReorderTasks();
  const reorderSubtasks = useReorderSubtasks();
  const [selectedCategory, setSelectedCategory] =
    useState<TaskCategory>("uncategorised");
  const [searchQuery, setSearchQuery] = useState("");
  const [sortMode, setSortMode] = useState<TaskSortMode>("manual");
  const [newTaskTitle, setNewTaskTitle] = useState("");
  const [isAddingTask, setIsAddingTask] = useState(false);
  const [parentPath, setParentPath] = useState<string[]>([]);
  const [pendingCompletionTaskIds, setPendingCompletionTaskIds] = useState<
    Set<string>
  >(() => new Set());
  const [previewTasks, setPreviewTasks] = useState<TaskData[] | null>(null);
  const previewTasksRef = useRef<TaskData[] | null>(null);
  const [isDragging, setIsDragging] = useState(false);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;

    if (isOpen && !dialog.open) {
      previousFocusRef.current =
        document.activeElement instanceof HTMLElement
          ? document.activeElement
          : null;
      dialog.showModal();
    } else if (!isOpen && dialog.open) {
      dialog.close();
      const previousFocus = previousFocusRef.current;
      previousFocusRef.current = null;
      if (previousFocus?.isConnected) previousFocus.focus();
    }
  }, [isOpen]);

  useEffect(() => {
    if (!isOpen) return;
    const selectedTabIndex = TASK_CATEGORY_ORDER.indexOf(selectedCategory);
    tabRefs.current[selectedTabIndex]?.focus();
  }, [isOpen, selectedCategory]);

  useEffect(() => {
    if (isOpen && !wasOpenRef.current) {
      setSelectedCategory(getHighestPriorityActiveCategory(tasks));
      setSearchQuery("");
      setSortMode("manual");
      setParentPath([]);
      setNewTaskTitle("");
      setPendingCompletionTaskIds(new Set());
    }
    wasOpenRef.current = isOpen;
  }, [isOpen, tasks]);

  const updatePreviewTasks = useCallback((nextTasks: TaskData[] | null) => {
    previewTasksRef.current = nextTasks;
    setPreviewTasks(nextTasks);
  }, []);

  const handleTaskExitStart = useCallback((id: string) => {
    setPendingCompletionTaskIds((current) => new Set(current).add(id));
  }, []);

  const handleTaskExitEnd = useCallback((id: string, wasFocused: boolean) => {
    setPendingCompletionTaskIds((current) => {
      if (!current.has(id)) return current;
      const next = new Set(current);
      next.delete(id);
      return next;
    });
    if (!wasFocused) return;
    const focusScope = taskFocusScopeRef.current;
    if (!focusScope) return;

    const taskRows = Array.from(
      focusScope.querySelectorAll<HTMLLIElement>(
        'li[data-task-surface="drawer"]',
      ),
    ).filter((task) => !task.closest("[hidden]"));
    const currentIndex = taskRows.findIndex(
      (task) => task.dataset.taskId === id,
    );
    const nextTask =
      taskRows
        .slice(currentIndex + 1)
        .find((task) => task.dataset.taskId !== id) ??
      taskRows
        .slice(0, currentIndex)
        .reverse()
        .find((task) => task.dataset.taskId !== id);

    if (nextTask) {
      nextTask.focus();
      return;
    }

    const fallback =
      dialogRef.current?.querySelector<HTMLInputElement>(
        'input[name="taskSearch"]',
      ) ??
      dialogRef.current?.querySelector<HTMLInputElement>(
        'input[name="taskTitle"]',
      );
    fallback?.focus();
  }, []);

  const handleTaskReopened = useCallback(
    (id: string, wasFocused: boolean) => {
      if (!wasFocused) return;
      window.requestAnimationFrame(() => {
        if (!dialogRef.current?.open) return;
        const taskRows = Array.from(
          taskFocusScopeRef.current?.querySelectorAll<HTMLLIElement>(
            'li[data-task-surface="drawer"]',
          ) ?? [],
        ).filter((task) => !task.closest("[hidden]"));
        const reopenedTask = taskRows.find(
          (task) => task.dataset.taskId === id,
        );
        if (reopenedTask) {
          reopenedTask.focus();
          return;
        }

        const fallback =
          searchQuery.trim().length > 0
            ? dialogRef.current?.querySelector<HTMLInputElement>(
                'input[name="taskSearch"]',
              )
            : tabRefs.current[TASK_CATEGORY_ORDER.indexOf(selectedCategory)];
        fallback?.focus();
      });
    },
    [searchQuery, selectedCategory],
  );

  const currentTasks = previewTasks ?? tasks;
  const activeTasks = useMemo(
    () => getActiveTasks(currentTasks),
    [currentTasks],
  );
  const isSearchActive = searchQuery.trim().length > 0;
  const matchedTasks = useMemo(
    () => filterTasksByQuery(activeTasks, searchQuery, subtasks),
    [activeTasks, searchQuery, subtasks],
  );
  const visibleTasks = useMemo(
    () =>
      isSearchActive
        ? matchedTasks
        : matchedTasks.filter((task) => task.category === selectedCategory),
    [isSearchActive, matchedTasks, selectedCategory],
  );
  const sortedTasks = useMemo(
    () =>
      sortMode === "due-date" ? sortTasksByDueAt(visibleTasks) : visibleTasks,
    [sortMode, visibleTasks],
  );
  const visibleGroups = useMemo(
    () => groupByCategory(sortedTasks),
    [sortedTasks],
  );
  const completedTaskGroups = useMemo(
    () =>
      getCompletedTaskGroups(tasks).filter(
        (group) => group.category === selectedCategory,
      ),
    [selectedCategory, tasks],
  );

  const pendingCompletionCategories = useMemo(
    () =>
      new Set(
        tasks
          .filter((task) => pendingCompletionTaskIds.has(task.id))
          .map((task) => task.category),
      ),
    [pendingCompletionTaskIds, tasks],
  );
  const visibleCategories = useMemo(
    () =>
      TASK_CATEGORY_ORDER.filter(
        (category) =>
          (isSearchActive
            ? visibleGroups[category].length > 0
            : category === selectedCategory) ||
          pendingCompletionCategories.has(category),
      ),
    [
      isSearchActive,
      pendingCompletionCategories,
      selectedCategory,
      visibleGroups,
    ],
  );

  const pathIsValid = useMemo(() => {
    if (parentPath.length === 0) return true;
    const task = tasks.find((item) => item.id === parentPath[0]);
    if (!task) return false;

    let expectedParentId: string | null = null;
    for (const subtaskId of parentPath.slice(1)) {
      const subtask = subtasks.find((item) => item.id === subtaskId);
      if (
        !subtask ||
        subtask.taskId !== task.id ||
        subtask.parentSubtaskId !== expectedParentId
      ) {
        return false;
      }
      expectedParentId = subtask.id;
    }
    return true;
  }, [parentPath, subtasks, tasks]);

  useEffect(() => {
    if (!pathIsValid) setParentPath([]);
  }, [pathIsValid]);

  useEffect(() => {
    const taskIds = new Set(tasks.map((task) => task.id));
    setPendingCompletionTaskIds((current) => {
      const next = new Set([...current].filter((id) => taskIds.has(id)));
      return next.size === current.size ? current : next;
    });
  }, [tasks]);

  const currentPath = pathIsValid ? parentPath : [];
  const parentTask = currentPath.length
    ? tasks.find((task) => task.id === currentPath[0])
    : undefined;
  const parentSubtaskId =
    currentPath.length > 1 ? currentPath[currentPath.length - 1] : null;
  const currentParentTitle = parentSubtaskId
    ? subtasks.find((subtask) => subtask.id === parentSubtaskId)?.title
    : parentTask?.title;

  const handleClose = useCallback(() => {
    setParentPath([]);
    setSearchQuery("");
    setSortMode("manual");
    setNewTaskTitle("");
    updatePreviewTasks(null);
    setIsDragging(false);
    setPendingCompletionTaskIds(new Set());
    onClose();
  }, [onClose, updatePreviewTasks]);

  const handleAddTask = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const title = newTaskTitle.trim();
    if (!title || isAddingTask || isDragging) return;

    setIsAddingTask(true);
    try {
      const result = await addTask(title, undefined, selectedCategory);
      if (result?.success !== false) setNewTaskTitle("");
    } finally {
      setIsAddingTask(false);
    }
  };

  const handleMoveTask = useCallback(
    (taskId: string, category: TaskCategory) => {
      const beforeMove = useTasksStore.getState().tasks;
      const task = beforeMove.find((item) => item.id === taskId);
      if (!task || task.isCompleted || task.category === category) return;

      const movedTask = { ...task, category };
      const activeTasks = getActiveTasks(beforeMove);
      const remainingActiveTasks = activeTasks.filter(
        (item) => item.id !== taskId,
      );
      const lastDestinationIndex = remainingActiveTasks.reduce(
        (lastIndex, item, index) =>
          item.category === category ? index : lastIndex,
        -1,
      );
      remainingActiveTasks.splice(lastDestinationIndex + 1, 0, movedTask);
      void reorderTasks(mergeActiveTaskOrder(beforeMove, remainingActiveTasks));
    },
    [reorderTasks],
  );

  const handleDragStart = useCallback(() => {
    updatePreviewTasks(
      useTasksStore.getState().tasks.map((task) => ({ ...task })),
    );
    setIsDragging(true);
  }, [updatePreviewTasks]);

  const handleDragOver = useCallback(
    (event: Parameters<DragOverEvent>[0]) => {
      if (previewTasksRef.current === null) return;
      try {
        const { source, target } = event.operation;
        if (!isSortable(source) || source.type !== "task") return;
        if (!target || !isSortable(target) || target.type !== "task") return;

        const current =
          previewTasksRef.current ?? useTasksStore.getState().tasks;
        const sourceTask = current.find(
          (task) => task.id === String(source.id),
        );
        const targetTask = current.find(
          (task) => task.id === String(target.id),
        );
        if (
          !sourceTask ||
          !targetTask ||
          sourceTask.category !== targetTask.category
        ) {
          return;
        }

        const currentActiveTasks = getActiveTasks(current);
        const currentVisibleTasks = isSearchActive
          ? filterTasksByQuery(currentActiveTasks, searchQuery, subtasks)
          : currentActiveTasks.filter(
              (task) => task.category === selectedCategory,
            );
        const groupedVisible = groupByCategory(currentVisibleTasks);
        const moved = move(groupedVisible, event) as GroupedTasks;
        const visibleIds = new Set(currentVisibleTasks.map((task) => task.id));
        const nextActiveTasks = [...currentActiveTasks];

        for (const category of TASK_CATEGORY_ORDER) {
          const positions = currentActiveTasks.flatMap((task, index) =>
            task.category === category && visibleIds.has(task.id)
              ? [index]
              : [],
          );
          positions.forEach((position, index) => {
            const movedTask = moved[category][index];
            if (movedTask) nextActiveTasks[position] = movedTask;
          });
        }

        updatePreviewTasks(mergeActiveTaskOrder(current, nextActiveTasks));
      } catch {
        updatePreviewTasks(null);
      }
    },
    [
      isSearchActive,
      searchQuery,
      selectedCategory,
      subtasks,
      updatePreviewTasks,
    ],
  );

  const handleDragEnd = useCallback(
    (event: Parameters<DragEndEvent>[0]) => {
      setIsDragging(false);
      const source = event.operation.source;
      if (isSortable(source) && source.type === "subtask") {
        updatePreviewTasks(null);
        if (event.canceled) return;

        const target = event.operation.target;
        if (target && (!isSortable(target) || target.type !== "subtask"))
          return;
        const sourceId = String(source.id).replace(/^subtask-/, "");
        const targetId = target
          ? String(target.id).replace(/^subtask-/, "")
          : null;
        const before = target ? source.index > target.index : false;
        void reorderSubtasks(sourceId, targetId, before);
        return;
      }

      const nextTasks = previewTasksRef.current;
      if (event.canceled || !nextTasks) {
        updatePreviewTasks(null);
        return;
      }
      void reorderTasks(nextTasks).finally(() => updatePreviewTasks(null));
    },
    [reorderSubtasks, reorderTasks, updatePreviewTasks],
  );

  const handleCategoryKeyDown = (
    event: React.KeyboardEvent<HTMLButtonElement>,
    index: number,
  ) => {
    let nextIndex: number | undefined;
    if (event.key === "ArrowRight")
      nextIndex = (index + 1) % TASK_CATEGORY_ORDER.length;
    if (event.key === "ArrowLeft") {
      nextIndex =
        (index - 1 + TASK_CATEGORY_ORDER.length) % TASK_CATEGORY_ORDER.length;
    }
    if (event.key === "Home") nextIndex = 0;
    if (event.key === "End") nextIndex = TASK_CATEGORY_ORDER.length - 1;
    if (nextIndex === undefined) return;

    event.preventDefault();
    setSelectedCategory(TASK_CATEGORY_ORDER[nextIndex]);
    tabRefs.current[nextIndex]?.focus();
  };

  return (
    <dialog
      ref={dialogRef}
      className="task-drawer text-base-content backdrop:bg-base-content/35 fixed inset-y-0 right-0 z-50 m-0 h-dvh max-h-none w-full max-w-none overflow-hidden border-0 bg-transparent p-0 md:w-[32rem] md:max-w-[calc(100vw-16rem)]"
      aria-labelledby="task-drawer-title"
      onCancel={(event) => {
        event.preventDefault();
        handleClose();
      }}
      onClick={(event) => {
        if (event.target === event.currentTarget) handleClose();
      }}
    >
      {isOpen && (
        <div className="bg-base-100 flex h-full flex-col shadow-xl">
          <header className="border-base-content/15 flex items-center justify-between gap-3 border-b p-4 sm:p-5">
            <div className="flex min-w-0 items-center gap-3">
              {currentPath.length > 0 && (
                <Button
                  type="button"
                  size="sm"
                  color="ghost"
                  className="min-h-11 shrink-0 gap-1 px-2"
                  onClick={() => setParentPath((path) => path.slice(0, -1))}
                  aria-label="Back"
                >
                  <MdArrowBack aria-hidden="true" size={18} />
                  Back
                </Button>
              )}
              <div className="min-w-0">
                <h2
                  id="task-drawer-title"
                  className="text-base-content truncate text-xl font-semibold"
                >
                  {currentParentTitle
                    ? `Subtasks for ${currentParentTitle}`
                    : "Tasks"}
                </h2>
                {currentPath.length > 0 && (
                  <p className="text-base-content/70 text-sm">
                    Direct subtasks only
                  </p>
                )}
              </div>
            </div>
            <Button
              type="button"
              size="sm"
              color="ghost"
              className="min-h-11 min-w-11 shrink-0"
              onClick={handleClose}
              aria-label="Close tasks"
            >
              <MdClose aria-hidden="true" size={20} />
            </Button>
          </header>

          <DragDropProvider
            sensors={[
              PointerSensor.configure({
                activationConstraints: [
                  new PointerActivationConstraints.Distance({ value: 5 }),
                  new PointerActivationConstraints.Delay({
                    value: 200,
                    tolerance: 10,
                  }),
                ],
                preventActivation: (event, source) => {
                  const handle = source.element?.querySelector(
                    '[aria-label^="Drag to reorder"]',
                  );
                  if (!handle) return false;
                  return !(
                    event.target instanceof Node &&
                    handle.contains(event.target)
                  );
                },
              }),
              KeyboardSensor,
            ]}
            onDragStart={handleDragStart}
            onDragOver={handleDragOver}
            onDragEnd={handleDragEnd}
          >
            <div className="min-h-0 flex-1 overflow-y-auto p-4 sm:p-5">
              {currentPath.length > 0 && parentTask && currentParentTitle ? (
                <SubtaskChecklist
                  taskId={parentTask.id}
                  taskTitle={parentTask.title}
                  parentSubtaskId={parentSubtaskId}
                  parentTitle={currentParentTitle}
                  navigationMode
                  onOpenSubtasks={(subtaskId) =>
                    setParentPath((path) => [...path, subtaskId])
                  }
                />
              ) : (
                <>
                  <div
                    className="border-base-content/15 flex flex-wrap gap-1 overflow-x-auto border-b pb-3"
                    role="tablist"
                    aria-label="Task categories"
                  >
                    {TASK_CATEGORY_ORDER.map((category, index) => (
                      <button
                        key={category}
                        ref={(node) => {
                          tabRefs.current[index] = node;
                        }}
                        type="button"
                        role="tab"
                        id={`task-category-tab-${category}`}
                        aria-selected={selectedCategory === category}
                        aria-controls={
                          selectedCategory === category
                            ? "task-category-panel"
                            : undefined
                        }
                        tabIndex={selectedCategory === category ? 0 : -1}
                        disabled={isDragging}
                        className={`focus-visible:outline-primary min-h-11 rounded-md px-3 text-sm font-medium transition-colors duration-500 focus-visible:outline-2 focus-visible:outline-offset-2 ${selectedCategory === category ? "bg-primary text-primary-content" : "hover:bg-base-200"}`.trim()}
                        onClick={() => setSelectedCategory(category)}
                        onKeyDown={(event) =>
                          handleCategoryKeyDown(event, index)
                        }
                      >
                        {TASK_CATEGORY_LABELS[category]}
                      </button>
                    ))}
                  </div>

                  <div className="mt-4 grid gap-4">
                    <Input
                      label="Search tasks"
                      name="taskSearch"
                      type="search"
                      inputSize="sm"
                      placeholder="Title, description, or subtask…"
                      autoComplete="off"
                      value={searchQuery}
                      disabled={isDragging}
                      onChange={(event) => setSearchQuery(event.target.value)}
                    />
                    {isSearchActive && (
                      <p
                        className="text-base-content/70 -mt-2 text-sm"
                        role="status"
                      >
                        Active Task results include all categories. The
                        completed archive follows the selected category.
                      </p>
                    )}

                    <label className="flex flex-col gap-1 text-sm font-medium">
                      <span>Sort tasks</span>
                      <select
                        className="select select-bordered select-sm bg-base-100 min-h-11 w-full"
                        value={sortMode}
                        disabled={isDragging}
                        onChange={(event) =>
                          setSortMode(event.target.value as TaskSortMode)
                        }
                      >
                        <option value="manual">Manual order</option>
                        <option value="due-date">
                          Due date, soonest first
                        </option>
                      </select>
                    </label>

                    <form
                      className="flex flex-col gap-2 sm:flex-row"
                      aria-busy={isAddingTask}
                      onSubmit={(event) => void handleAddTask(event)}
                    >
                      <Input
                        id={newTaskInputId}
                        label="New task title"
                        name="taskTitle"
                        type="text"
                        inputSize="sm"
                        value={newTaskTitle}
                        autoComplete="off"
                        disabled={isAddingTask || isDragging}
                        onChange={(event) =>
                          setNewTaskTitle(event.target.value)
                        }
                        className="min-w-0 flex-1"
                      />
                      <Button
                        type="submit"
                        className="min-h-11 shrink-0 sm:mt-6"
                        disabled={isDragging || !newTaskTitle.trim()}
                        loading={isAddingTask}
                      >
                        Add task
                      </Button>
                    </form>
                  </div>

                  <div
                    ref={taskFocusScopeRef}
                    id="task-category-panel"
                    className="mt-5 space-y-5"
                    role="tabpanel"
                    aria-labelledby={`task-category-tab-${selectedCategory}`}
                    tabIndex={0}
                  >
                    {isSearchActive &&
                    sortedTasks.length === 0 &&
                    pendingCompletionTaskIds.size === 0 ? (
                      <p
                        className="text-base-content/70 rounded-md border border-dashed p-4 text-center"
                        role="status"
                      >
                        No tasks match “{searchQuery.trim()}”.
                      </p>
                    ) : (
                      visibleCategories.map((category) => (
                        <section
                          key={category}
                          aria-label={`${TASK_CATEGORY_LABELS[category]} tasks`}
                        >
                          {isSearchActive && (
                            <h3 className="mb-2 text-base font-semibold">
                              {TASK_CATEGORY_LABELS[category]}
                            </h3>
                          )}
                          {visibleGroups[category].length > 0 ||
                          pendingCompletionCategories.has(category) ? (
                            <TaskList
                              columnCategory={category}
                              isSortingDisabled={sortMode === "due-date"}
                              tasks={visibleGroups[category]}
                              onTaskExitStart={handleTaskExitStart}
                              onTaskExitEnd={handleTaskExitEnd}
                              onOpenSubtasks={(taskId) =>
                                setParentPath([taskId])
                              }
                              onMoveCategory={handleMoveTask}
                            />
                          ) : (
                            !isSearchActive && (
                              <p className="text-base-content/70 rounded-md border border-dashed p-4 text-center">
                                No tasks in this category.
                              </p>
                            )
                          )}
                        </section>
                      ))
                    )}

                    <TaskArchive
                      key={selectedCategory}
                      groups={completedTaskGroups}
                      category={selectedCategory}
                      showWhenEmpty
                      onTaskReopened={handleTaskReopened}
                      onOpenSubtasks={(taskId) => setParentPath([taskId])}
                    />
                  </div>
                </>
              )}
            </div>
          </DragDropProvider>
        </div>
      )}
    </dialog>
  );
};

export default TaskDrawer;
