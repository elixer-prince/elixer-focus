// @ts-expect-error Node types are not included in the web project.
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
// @ts-expect-error Node types are not included in the web project.
import { dirname, join } from "node:path";
// @ts-expect-error Node types are not included in the web project.
import { fileURLToPath } from "node:url";

import { useTasksStore } from "@/features/tasks/stores/tasks-store";
import { useSubtasksStore } from "@/features/tasks/stores/subtasks-store";
import { useJournalStore } from "@/features/journal/stores/journal-store";
import { useCalendarStore } from "@/features/calendar/stores/calendar-store";
import { useSleepScheduleStore } from "@/features/sleep-schedule/stores/sleep-schedule-store";
import { setBrainDumpState } from "@/features/brain-dump/stores/brain-dump-store";
import { useCountdownTimerStore } from "@/features/countdown-timer/stores/countdown-store";
import { useSessionStore } from "@/features/countdown-timer/stores/session-store";
import { useSessionHistoryStore } from "@/features/countdown-timer/stores/session-history-store";
import { useProfileStore } from "@/features/profile/stores/profile-store";
import { useMusicPlayerStore } from "@/features/music-player/stores/store";
import { useBackgroundStore } from "@/features/backgrounds/stores/background-store";
import { syncAdapters } from "@/features/sync/services/sync-registry";
import { useThemeStore } from "@/stores/theme";

const FIXTURE_PATH = join(
  dirname(fileURLToPath(import.meta.url)),
  "fixtures",
  "sync-contract.json",
);

const T0 = Date.parse("2026-01-01T00:00:00.000Z");
const T1 = Date.parse("2026-01-02T00:00:00.000Z");
const T2 = Date.parse("2026-01-03T00:00:00.000Z");
const T3 = Date.parse("2026-01-04T00:00:00.000Z");
const T4 = Date.parse("2026-01-05T00:00:00.000Z");
const T5 = Date.parse("2026-01-06T00:00:00.000Z");
const T6 = Date.parse("2026-01-07T00:00:00.000Z");

const TASK_ID = "11111111-1111-4111-8111-111111111111";
const TASK_ID_2 = "22222222-2222-4222-8222-222222222222";
const SUBTASK_ID = "33333333-3333-4333-8333-333333333333";
const SUBTASK_CHILD_ID = "44444444-4444-4444-8444-444444444444";
const ENTRY_ID = "55555555-5555-4555-8555-555555555555";
const NOTE_ID = "66666666-6666-4666-8666-666666666666";
const SERIES_ID = "77777777-7777-4777-8777-777777777777";
const SEGMENT_ID = "88888888-8888-4888-8888-888888888888";
const SEGMENT_ID_2 = "99999999-9999-4999-8999-999999999999";
const OCCURRENCE_ID = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
const OCCURRENCE_ID_2 = "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb";
const SLEEP_RECORD_ID = "cccccccc-cccc-4ccc-8ccc-cccccccccccc";
const SLEEP_RECORD_ID_2 = "dddddddd-dddd-4ddd-8ddd-dddddddddddd";
const RECOVERY_ID = "eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee";
const THOUGHT_ID = "ffffffff-ffff-4fff-8fff-ffffffffffff";
const SESSION_ID = "12121212-1212-4212-8212-121212121212";
const INTERVAL_ID = "13131313-1313-4313-8313-131313131313";
const INTERVAL_ID_2 = "14141414-1414-4414-8414-141414141414";
const TIMER_RUN_ID = "15151515-1515-4151-8151-151515151515";
const TIMER_TRANSITION_ID = "16161616-1616-4161-8161-161616161616";

const seedStores = () => {
  localStorage.clear();

  useTasksStore.setState({
    tasks: [
      {
        id: TASK_ID,
        title: "Write spec",
        category: "urgent-important",
        isCompleted: false,
        isSelected: true,
        description: "Draft the contract",
        defaultDurationMinutes: 45,
        dueAt: T2,
        createdAt: T0,
        updatedAt: T1,
      },
      {
        id: TASK_ID_2,
        title: "Finished task",
        category: "uncategorised",
        isCompleted: true,
        isSelected: false,
        completedAt: T3,
        createdAt: T0,
        updatedAt: T3,
      },
    ],
    taskHistory: [],
  });

  useSubtasksStore.setState({
    subtasks: [
      {
        id: SUBTASK_ID,
        taskId: TASK_ID,
        parentSubtaskId: null,
        title: "Parent subtask",
        isCompleted: false,
        position: 0,
        createdAt: T0,
        updatedAt: T1,
      },
      {
        id: SUBTASK_CHILD_ID,
        taskId: TASK_ID,
        parentSubtaskId: SUBTASK_ID,
        title: "Child subtask",
        isCompleted: true,
        position: 1,
        createdAt: T1,
        updatedAt: T2,
      },
    ],
  });

  useJournalStore.setState({
    entries: [
      {
        id: ENTRY_ID,
        date: "2026-01-05",
        userId: null,
        content: "# Journal",
        createdAt: T0,
        updatedAt: T1,
      },
    ],
    notes: [
      {
        id: NOTE_ID,
        dailyEntryId: ENTRY_ID,
        userId: null,
        title: "Quick thought",
        content: "Note body",
        mood: "calm",
        imageUrls: ["https://example.com/note.png"],
        sessionId: SESSION_ID,
        noteType: "reflection",
        createdAt: T0,
        updatedAt: T1,
      },
    ],
  });

  useCalendarStore.setState({
    recurrenceSeries: [
      {
        id: SERIES_ID,
        taskId: TASK_ID,
        startDate: "2026-01-05",
        isActive: true,
        createdAt: T0,
        updatedAt: T1,
      },
    ],
    recurrenceRuleSegments: [
      {
        id: SEGMENT_ID,
        seriesId: SERIES_ID,
        effectiveFrom: "2026-01-05",
        frequency: "weekly",
        interval: 2,
        weekdays: [1, 3, 5],
        startTime: "09:00",
        durationMinutes: 60,
        createdAt: T0,
        updatedAt: T1,
      },
      {
        id: SEGMENT_ID_2,
        seriesId: SERIES_ID,
        effectiveFrom: "2026-01-06",
        effectiveThrough: "2026-02-01",
        frequency: "monthly",
        interval: 1,
        monthlyMode: "weekdayOrdinal",
        weekday: 2,
        weekdayOrdinal: "last",
        startTime: "18:30",
        durationMinutes: 30,
        occurrenceCount: 10,
        createdAt: T1,
        updatedAt: T2,
      },
    ],
    scheduledOccurrences: [
      {
        id: OCCURRENCE_ID,
        taskId: TASK_ID,
        seriesId: SERIES_ID,
        segmentId: SEGMENT_ID,
        date: "2026-01-07",
        startTime: "09:00",
        durationMinutes: 60,
        title: "Weekly sync",
        description: "Occurrence detail",
        category: "urgent-important",
        isCompleted: true,
        completedAt: T4,
        isSkipped: false,
        createdAt: T0,
        updatedAt: T4,
      },
      {
        id: OCCURRENCE_ID_2,
        taskId: TASK_ID_2,
        date: "2026-01-08",
        title: "Skipped occurrence",
        category: "uncategorised",
        isCompleted: false,
        isSkipped: true,
        createdAt: T1,
        updatedAt: T2,
      },
    ],
    pendingSleepEventMigration: [],
    weekStartsOn: 1,
  });

  useSleepScheduleStore.setState({
    settings: {
      wakeTime: "07:00",
      targetSleepDurationMinutes: 480,
      bedTimeOverride: null,
      createdAt: T0,
      updatedAt: T1,
    },
    actualRecords: [
      {
        id: SLEEP_RECORD_ID,
        sleepDate: "2026-01-05",
        bedAt: Date.parse("2026-01-04T23:00:00.000Z"),
        wakeAt: Date.parse("2026-01-05T07:00:00.000Z"),
        createdAt: T0,
        updatedAt: T1,
      },
      {
        id: SLEEP_RECORD_ID_2,
        sleepDate: "2026-01-06",
        bedAt: Date.parse("2026-01-06T23:30:00.000Z"),
        wakeAt: null,
        createdAt: T1,
        updatedAt: T1,
      },
    ],
    recoveryEntries: [
      {
        id: RECOVERY_ID,
        legacyEvent: { id: "legacy-1", kind: "wake", at: 12345 },
        reason: "invalidEvent",
        createdAt: T0,
        updatedAt: T1,
      },
    ],
  });

  setBrainDumpState({
    thoughts: [
      {
        id: THOUGHT_ID,
        content: "Ship the contract test",
        createdAt: T0,
        updatedAt: T1,
        lastMutationId: "mutation-1",
        userId: null,
      },
    ],
  });

  useSessionStore.setState({
    focusDuration: 50,
    shortBreakDuration: 10,
    longBreakDuration: 20,
    sessionCountLimit: 6,
    attributeSessionOverrun: true,
    timerMode: "stopwatch",
    adaptiveBreakRatio: 0.25,
    createdAt: T0,
    updatedAt: T1,
  });

  const stopwatchState = {
    status: "running" as const,
    elapsedMilliseconds: 45_678,
    segmentStartedAt: "2026-01-08T00:00:00.000Z",
    resumeOnModeReturn: false,
    resumeCountdownOnReturn: true,
  };

  useCountdownTimerStore.setState({
    stopwatchState,
    activeTimerSnapshot: {
      status: "paused",
      currentSessionType: "Focus",
      currentSessionCount: 2,
      sessionDurationSeconds: 3_000,
      sessionProgressSeconds: 300,
      segmentStartedAt: null,
      endsAt: null,
      pausedRemainingSeconds: 2_700,
      timerRunId: TIMER_RUN_ID,
      activeRunDurationSeconds: 3_000,
      adaptiveBreakOverrideSeconds: null,
      stopwatchState,
      transitionId: TIMER_TRANSITION_ID,
      createdAt: "2026-01-01T00:00:00.000Z",
      updatedAt: "2026-01-02T00:00:00.000Z",
    },
  });

  useSessionHistoryStore.setState({
    sessions: [
      {
        id: SESSION_ID,
        sessionType: "Focus",
        durationInSeconds: 3000,
        completedAt: T5,
        createdAt: T5,
        updatedAt: T5,
      },
    ],
    lastCompletedSession: null,
    trackedIntervals: [
      {
        id: INTERVAL_ID,
        kind: "idle",
        startedAt: T5,
        endedAt: T6,
        sessionId: null,
        userId: null,
        createdAt: T5,
        updatedAt: T6,
      },
      {
        id: INTERVAL_ID_2,
        kind: "overrun",
        startedAt: T6,
        endedAt: null,
        sessionId: SESSION_ID,
        userId: null,
        createdAt: T6,
        updatedAt: T6,
      },
    ],
    reflectionDraft: "",
  });

  useProfileStore.setState({
    displayName: "Contract User",
    bio: "Round trip bio",
    createdAt: T0,
    updatedAt: T1,
  });

  useMusicPlayerStore.setState({
    chosenSongId: "dQw4w9WgXcQ",
    songs: [
      {
        id: "dQw4w9WgXcQ",
        title: "Custom song",
        src: "https://www.youtube.com/watch?v=dQw4w9WgXcQ",
        isRecommended: false,
        isCustom: true,
        createdAt: T0,
        updatedAt: T1,
      },
      {
        id: "recommended-default",
        title: "Recommended song",
        src: "https://www.youtube.com/watch?v=recommendeddefault",
        isRecommended: true,
        isCustom: false,
        createdAt: T0,
        updatedAt: T0,
      },
    ],
  });

  useThemeStore.setState({
    currentTheme: "forest",
    createdAt: T0,
    updatedAt: T1,
    themeSyncInitialized: true,
    themeSyncRequestStarted: false,
    themeSyncRequestInFlight: false,
    themeSelectionChangedDuringSync: false,
    themeSyncNeedsPush: false,
  });
  useBackgroundStore.getState().reset();
  useBackgroundStore.setState({
    activeBackgroundId: null,
    createdAt: T0,
    updatedAt: T1,
    backgroundSyncInitialized: true,
  });
};

const extractPayload = () => {
  const payload: Record<string, unknown> = {};
  syncAdapters.forEach((adapter) => {
    payload[adapter.key] = adapter.extract();
  });
  return payload;
};

describe("sync wire contract fixture", () => {
  beforeEach(seedStores);

  it("covers every registered feature adapter", () => {
    const payload = extractPayload();
    expect(Object.keys(payload).sort()).toEqual(
      syncAdapters.map((adapter) => adapter.key).sort(),
    );
    expect(Object.keys(payload)).toHaveLength(20);
  });

  it("extracts background metadata only and keeps settings as a singleton", () => {
    const payload = extractPayload();
    const assets = payload.backgroundAssets as Array<Record<string, unknown>>;
    const settings = payload.backgroundSettings as Array<
      Record<string, unknown>
    >;

    expect(assets).toEqual([]);
    expect(settings).toEqual([
      {
        activeBackgroundId: null,
        createdAt: "2026-01-01T00:00:00.000Z",
        updatedAt: "2026-01-02T00:00:00.000Z",
      },
    ]);
    expect(settings[0]).not.toHaveProperty("id");
    expect(settings[0]).not.toHaveProperty("url");
    expect(settings[0]).not.toHaveProperty("objectKey");
  });

  it("extracts theme settings as a singleton without an id", () => {
    const payload = extractPayload();
    const themeSettings = payload.themeSettings as Array<
      Record<string, unknown>
    >;

    expect(themeSettings).toHaveLength(1);
    expect(themeSettings[0]).toMatchObject({
      theme: "forest",
      createdAt: "2026-01-01T00:00:00.000Z",
      updatedAt: "2026-01-02T00:00:00.000Z",
    });
    expect(themeSettings[0]).not.toHaveProperty("id");
    expect(themeSettings[0]).not.toHaveProperty("initialSync");
  });

  it("stamps createdAt and updatedAt on every extracted entity", () => {
    const payload = extractPayload();
    syncAdapters.forEach((adapter) => {
      adapter.extract().forEach((entity) => {
        expect(entity.createdAt, `${adapter.key} createdAt`).toMatch(
          /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/,
        );
        expect(entity.updatedAt, `${adapter.key} updatedAt`).toMatch(
          /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/,
        );
      });
    });
    expect(payload).toBeDefined();
  });

  it("syncs custom music songs only", () => {
    const payload = extractPayload();
    const songs = payload.musicSongs as Array<Record<string, unknown>>;
    expect(songs).toHaveLength(1);
    expect(songs[0].id).toBe("dQw4w9WgXcQ");
    expect(songs[0]).not.toHaveProperty("isRecommended");
    expect(songs[0].isCustom).toBe(true);
  });

  it("includes the live Stopwatch state in the active timer singleton", () => {
    const payload = extractPayload();
    const activeTimer = payload.activeTimer as Array<Record<string, unknown>>;

    expect(activeTimer[0].stopwatchState).toEqual({
      status: "running",
      elapsedMilliseconds: 45_678,
      segmentStartedAt: "2026-01-08T00:00:00.000Z",
      resumeOnModeReturn: false,
      resumeCountdownOnReturn: true,
    });
  });

  it("matches the committed contract fixture", () => {
    const payload = extractPayload();

    const shouldUpdate =
      (
        globalThis as {
          process?: { env?: Record<string, string | undefined> };
        }
      ).process?.env?.UPDATE_SYNC_CONTRACT === "1";

    if (shouldUpdate) {
      mkdirSync(dirname(FIXTURE_PATH), { recursive: true });
      writeFileSync(FIXTURE_PATH, `${JSON.stringify(payload, null, 2)}\n`);
    }

    expect(existsSync(FIXTURE_PATH)).toBe(true);
    const fixture = JSON.parse(readFileSync(FIXTURE_PATH, "utf8"));
    expect(payload).toEqual(fixture);
  });
});
