import { readBrainDumpThoughts } from "@/features/brain-dump/services/brain-dump-coordinator";
import {
  setBrainDumpState,
  useBrainDumpStore,
} from "@/features/brain-dump/stores/brain-dump-store";
import { useTasksStore } from "@/features/tasks/stores/tasks-store";
import { useBackgroundStore } from "@/features/backgrounds/stores/background-store";
import {
  createIdleStopwatchState,
  useCountdownTimerStore,
} from "@/features/countdown-timer/stores/countdown-store";
import { useSessionStore } from "@/features/countdown-timer/stores/session-store";
import { syncAdapters } from "@/features/sync/services/sync-registry";
import { DEFAULT_THEME, useThemeStore } from "@/stores/theme";
import type { Task } from "@elixer-focus/shared/tasks";

const brainDumpAdapter = syncAdapters.find(
  (adapter) => adapter.key === "brainDumpThoughts",
)!;
const tasksAdapter = syncAdapters.find((adapter) => adapter.key === "tasks")!;
const timerSettingsAdapter = syncAdapters.find(
  (adapter) => adapter.key === "timerSettings",
)!;
const activeTimerAdapter = syncAdapters.find(
  (adapter) => adapter.key === "activeTimer",
)!;
const themeSettingsAdapter = syncAdapters.find(
  (adapter) => adapter.key === "themeSettings",
)!;
const backgroundAssetsAdapter = syncAdapters.find(
  (adapter) => adapter.key === "backgroundAssets",
)!;
const backgroundSettingsAdapter = syncAdapters.find(
  (adapter) => adapter.key === "backgroundSettings",
)!;

const ACTIVE_TIMER = {
  status: "running" as const,
  currentSessionType: "Focus" as const,
  currentSessionCount: 2,
  sessionDurationSeconds: 1_500,
  sessionProgressSeconds: 300,
  segmentStartedAt: "2026-12-06T00:00:00.000Z",
  endsAt: "2026-12-06T00:20:00.000Z",
  pausedRemainingSeconds: null,
  timerRunId: "15151515-1515-4151-8151-151515151515",
  activeRunDurationSeconds: 1_500,
  adaptiveBreakOverrideSeconds: null,
  stopwatchState: {
    status: "running" as const,
    elapsedMilliseconds: 12_345,
    segmentStartedAt: "2026-12-06T00:00:00.000Z",
    resumeOnModeReturn: false,
    resumeCountdownOnReturn: true,
  },
  transitionId: "16161616-1616-4161-8161-161616161616",
  createdAt: "2026-12-06T00:00:00.000Z",
  updatedAt: "2026-12-06T01:00:00.000Z",
};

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
  setBrainDumpState({
    thoughts: [],
    readStatus: "loading",
    readError: null,
    captureDraft: "",
  });
  useTasksStore.setState({ tasks: [], taskHistory: [] });
  useBackgroundStore.setState({
    assets: [],
    activeBackgroundId: null,
    createdAt: 0,
    updatedAt: 0,
    backgroundSyncInitialized: false,
    previewBackgroundId: null,
    assetErrorId: null,
    assetError: null,
  });
  useCountdownTimerStore.setState({
    activeTimerSnapshot: null,
    stopwatchState: createIdleStopwatchState(),
  });
  useThemeStore.setState({
    currentTheme: DEFAULT_THEME,
    createdAt: 0,
    updatedAt: 0,
    themeSyncInitialized: false,
    themeSyncRequestStarted: false,
    themeSyncRequestInFlight: false,
    themeSelectionChangedDuringSync: false,
    themeSyncNeedsPush: false,
  });
});

describe("brain dump sync adapter", () => {
  it("keeps synced thoughts when local storage is reloaded", () => {
    localStorage.setItem(
      "brain-dump-storage",
      JSON.stringify({
        state: { thoughts: [], captureDraft: "Draft in progress" },
        version: 1,
      }),
    );
    brainDumpAdapter.apply([
      {
        id: "thought-1",
        content: "From server",
        createdAt: "2026-12-06T00:00:00.000Z",
        updatedAt: "2026-12-06T01:00:00.000Z",
        lastMutationId: "create-1",
      },
    ]);

    readBrainDumpThoughts();

    expect(useBrainDumpStore.getState().thoughts).toMatchObject([
      { id: "thought-1", content: "From server" },
    ]);
    expect(useBrainDumpStore.getState().captureDraft).toBe("Draft in progress");
    expect(
      JSON.parse(localStorage.getItem("brain-dump-storage")!).state
        .captureDraft,
    ).toBe("Draft in progress");
  });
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
        timerMode: "stopwatch",
        adaptiveBreakRatio: 0.25,
        createdAt: "2026-12-06T00:00:00.000Z",
        updatedAt: "2026-12-06T02:00:00.000Z",
      },
    ]);

    const state = useSessionStore.getState();
    expect(state.focusDuration).toBe(45);
    expect(state.timerMode).toBe("stopwatch");
    expect(state.createdAt).toBe(Date.parse("2026-12-06T00:00:00.000Z"));
    expect(state.updatedAt).toBe(Date.parse("2026-12-06T02:00:00.000Z"));

    const [entity] = timerSettingsAdapter.extract();
    expect(entity.updatedAt).toBe("2026-12-06T02:00:00.000Z");
    expect(entity.createdAt).toBe("2026-12-06T00:00:00.000Z");
    expect(entity.timerMode).toBe("stopwatch");
  });
});

describe("active timer sync adapter", () => {
  it("omits an untouched local timer snapshot", () => {
    expect(activeTimerAdapter.extract()).toEqual([]);
  });

  it("preserves the full wire snapshot and its timestamps", async () => {
    useCountdownTimerStore.setState({ activeTimerSnapshot: ACTIVE_TIMER });

    expect(activeTimerAdapter.extract()).toEqual([ACTIVE_TIMER]);

    useCountdownTimerStore.setState({ activeTimerSnapshot: null });
    await activeTimerAdapter.apply([ACTIVE_TIMER]);

    expect(useCountdownTimerStore.getState().activeTimerSnapshot).toEqual(
      ACTIVE_TIMER,
    );
    expect(useCountdownTimerStore.getState().stopwatchState).toEqual(
      ACTIVE_TIMER.stopwatchState,
    );
    expect(activeTimerAdapter.extract()).toEqual([ACTIVE_TIMER]);
  });

  it("restores legacy active timer records without Stopwatch state as idle", async () => {
    const { stopwatchState: _stopwatchState, ...legacyActiveTimer } =
      ACTIVE_TIMER;

    await activeTimerAdapter.apply([legacyActiveTimer]);

    expect(useCountdownTimerStore.getState().stopwatchState).toEqual(
      createIdleStopwatchState(),
    );
  });
});

describe("theme settings sync adapter", () => {
  it("extracts the selected theme as a timestamped singleton", () => {
    useThemeStore.setState({
      currentTheme: "forest",
      createdAt: Date.parse("2026-12-06T00:00:00.000Z"),
      updatedAt: Date.parse("2026-12-06T01:00:00.000Z"),
    });

    expect(themeSettingsAdapter.singleton).toBe(true);
    expect(themeSettingsAdapter.extract()).toEqual([
      {
        theme: "forest",
        createdAt: "2026-12-06T00:00:00.000Z",
        updatedAt: "2026-12-06T01:00:00.000Z",
      },
    ]);
  });

  it("applies a supported account theme and preserves its timestamps", () => {
    themeSettingsAdapter.apply([
      {
        theme: "forest",
        createdAt: "2026-12-06T00:00:00.000Z",
        updatedAt: "2026-12-06T02:00:00.000Z",
      },
    ]);

    expect(useThemeStore.getState()).toMatchObject({
      currentTheme: "forest",
      createdAt: Date.parse("2026-12-06T00:00:00.000Z"),
      updatedAt: Date.parse("2026-12-06T02:00:00.000Z"),
      themeSyncInitialized: true,
    });
    expect(themeSettingsAdapter.extract()[0].updatedAt).toBe(
      "2026-12-06T02:00:00.000Z",
    );
  });

  it("preserves a local theme selection made during initial sync with a later timestamp", () => {
    useThemeStore.setState({
      currentTheme: "forest",
      createdAt: 1_000,
      updatedAt: 3_000,
      themeSyncRequestStarted: true,
      themeSyncRequestInFlight: true,
      themeSelectionChangedDuringSync: true,
    });

    themeSettingsAdapter.apply(
      [
        {
          theme: DEFAULT_THEME,
          createdAt: "1970-01-01T00:00:01.000Z",
          updatedAt: "1970-01-01T00:00:05.000Z",
        },
      ],
      { clockOffsetMs: 1_000 },
    );

    expect(useThemeStore.getState()).toMatchObject({
      currentTheme: "forest",
      createdAt: 1_000,
      updatedAt: 4_001,
      themeSyncInitialized: true,
      themeSelectionChangedDuringSync: false,
      themeSyncNeedsPush: true,
    });
    const locallyStoredUpdatedAt = Date.parse(
      themeSettingsAdapter.extract()[0].updatedAt as string,
    );
    expect(locallyStoredUpdatedAt + 1_000).toBeGreaterThan(5_000);
  });

  it("ignores a remote theme that this browser does not support", () => {
    useThemeStore.setState({ currentTheme: "forest" });

    themeSettingsAdapter.apply([
      {
        theme: "unregistered-theme",
        createdAt: "2026-12-06T00:00:00.000Z",
        updatedAt: "2026-12-06T02:00:00.000Z",
      },
    ]);

    expect(useThemeStore.getState().currentTheme).toBe("forest");
    expect(useThemeStore.getState().themeSyncInitialized).toBe(true);
  });
});

describe("custom background sync adapters", () => {
  it("extracts background asset metadata and skips generic tombstone enqueueing", () => {
    const asset = {
      id: "asset-local",
      title: "Local background",
      mediaType: "image" as const,
      contentType: "image/png",
      sizeBytes: 123,
      createdAt: Date.parse("2026-12-06T00:00:00.000Z"),
      updatedAt: Date.parse("2026-12-06T01:00:00.000Z"),
    };
    useBackgroundStore.setState({ assets: [asset] });

    expect(backgroundAssetsAdapter.skipDeletes).toBe(true);
    expect(backgroundAssetsAdapter.extract()).toEqual([
      {
        id: asset.id,
        title: asset.title,
        mediaType: asset.mediaType,
        contentType: asset.contentType,
        sizeBytes: asset.sizeBytes,
        createdAt: "2026-12-06T00:00:00.000Z",
        updatedAt: "2026-12-06T01:00:00.000Z",
      },
    ]);
  });

  it("replaces local assets with the server list during initial reconciliation", () => {
    useBackgroundStore.setState({
      assets: [
        {
          id: "asset-stale",
          title: "Stale local background",
          mediaType: "image",
          contentType: "image/png",
          sizeBytes: 100,
          createdAt: 1_000,
          updatedAt: 2_000,
        },
      ],
      backgroundSyncInitialized: false,
    });

    backgroundAssetsAdapter.apply([
      {
        id: "asset-remote",
        title: "Remote background",
        mediaType: "image",
        contentType: "image/png",
        sizeBytes: 456,
        createdAt: "2026-12-06T02:00:00.000Z",
        updatedAt: "2026-12-06T03:00:00.000Z",
      },
    ]);

    expect(useBackgroundStore.getState().assets).toEqual([
      {
        id: "asset-remote",
        title: "Remote background",
        mediaType: "image",
        contentType: "image/png",
        sizeBytes: 456,
        createdAt: Date.parse("2026-12-06T02:00:00.000Z"),
        updatedAt: Date.parse("2026-12-06T03:00:00.000Z"),
      },
    ]);
  });

  it("merges remote assets and clears settings when initial sync has no row", () => {
    const localAsset = {
      id: "asset-local",
      title: "Local background",
      mediaType: "image" as const,
      contentType: "image/png",
      sizeBytes: 123,
      createdAt: 1_000,
      updatedAt: 2_000,
    };
    useBackgroundStore.setState({
      assets: [localAsset],
      backgroundSyncInitialized: true,
      activeBackgroundId: "asset-local",
      createdAt: 1_000,
      updatedAt: 2_000,
    });

    backgroundAssetsAdapter.apply([
      {
        id: "asset-remote",
        title: "Remote background",
        mediaType: "video",
        contentType: "video/mp4",
        sizeBytes: 456,
        createdAt: "2026-12-06T02:00:00.000Z",
        updatedAt: "2026-12-06T03:00:00.000Z",
      },
      { id: "asset-local", deletedAt: "2026-12-06T04:00:00.000Z" },
    ]);
    backgroundSettingsAdapter.apply([]);

    expect(useBackgroundStore.getState().assets).toEqual([
      {
        id: "asset-remote",
        title: "Remote background",
        mediaType: "video",
        contentType: "video/mp4",
        sizeBytes: 456,
        createdAt: Date.parse("2026-12-06T02:00:00.000Z"),
        updatedAt: Date.parse("2026-12-06T03:00:00.000Z"),
      },
    ]);
    expect(useBackgroundStore.getState()).toMatchObject({
      activeBackgroundId: null,
      createdAt: 0,
      updatedAt: 0,
    });
  });
});
