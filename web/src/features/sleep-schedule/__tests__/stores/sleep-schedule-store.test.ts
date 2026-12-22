import {
  migrateSleepScheduleData,
  useSleepScheduleStore,
} from "@/features/sleep-schedule/stores/sleep-schedule-store";

vi.mock(
  "@/features/sleep-schedule/services/sleep-schedule-coordinator",
  () => ({
    registerSleepScheduleStateHandler: vi.fn(),
    startSleepScheduleCoordinator: vi.fn(),
  }),
);

describe("Sleep Schedule store persistence", () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-12-10T10:00:00.000Z"));
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it("fills missing migration timestamps while preserving existing data (AC-7)", () => {
    const migratedAt = Date.now();
    const result = migrateSleepScheduleData(
      {
        settings: {
          wakeTime: "07:00",
          targetSleepDurationMinutes: 480,
          bedTimeOverride: null,
          createdAt: 100,
        },
        actualRecords: [
          {
            id: "sleep-1",
            sleepDate: "2026-12-09",
            bedAt: 1_000,
            wakeAt: null,
            createdAt: 200,
          },
        ],
        recoveryEntries: [
          {
            id: "recovery-1",
            legacyEvent: { type: "wake" },
            reason: "unmatchedWake",
          },
        ],
      },
      1,
    );

    expect(result.settings).toMatchObject({
      wakeTime: "07:00",
      createdAt: 100,
      updatedAt: migratedAt,
    });
    expect(result.actualRecords[0]).toMatchObject({
      id: "sleep-1",
      createdAt: 200,
      updatedAt: migratedAt,
    });
    expect(result.recoveryEntries[0]).toMatchObject({
      id: "recovery-1",
      createdAt: migratedAt,
      updatedAt: migratedAt,
    });
  });

  it("uses the versioned local storage key", () => {
    expect(useSleepScheduleStore.persist.getOptions()).toMatchObject({
      name: "sleep-schedule-storage",
      version: 2,
    });
  });

  it("restores default settings and empty collections for missing saved data (AC-7)", () => {
    const result = migrateSleepScheduleData(null, 0);

    expect(result.settings).toMatchObject({
      wakeTime: null,
      targetSleepDurationMinutes: 480,
      bedTimeOverride: null,
    });
    expect(result.actualRecords).toEqual([]);
    expect(result.recoveryEntries).toEqual([]);
  });
});
