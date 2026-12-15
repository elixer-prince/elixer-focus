import type { DistractionLog } from "@/features/countdown-timer/types/distraction-log";
import type { TrackedInterval } from "@/features/countdown-timer/types/tracked-interval";
import {
  getDistractionReasonSummary,
  getIdleIntervalRowsForDay,
  normalizeDistractionNote,
} from "@/features/countdown-timer/utils/distraction-logs";

const createInterval = (
  id: string,
  startedAt: number,
  endedAt: number | null,
  kind: TrackedInterval["kind"] = "idle",
): TrackedInterval => ({
  id,
  kind,
  startedAt,
  endedAt,
  sessionId: null,
  userId: null,
  createdAt: startedAt,
  updatedAt: endedAt ?? startedAt,
});

const createLog = (
  intervalId: string,
  reasonCode: DistractionLog["reasonCode"],
  id = `${intervalId}-${reasonCode}`,
): DistractionLog => ({
  id,
  intervalId,
  reasonCode,
  note: null,
  userId: null,
  createdAt: 1,
  updatedAt: 1,
});

describe("distraction log helpers", () => {
  it("normalizes blank notes and preserves nonblank content", () => {
    expect(normalizeDistractionNote("   ")).toBeNull();
    expect(normalizeDistractionNote("  useful note  ")).toBe("  useful note  ");
    expect(normalizeDistractionNote(null)).toBeNull();
  });

  it("rejects notes over 500 characters and non text values", () => {
    expect(() => normalizeDistractionNote("x".repeat(501))).toThrow(
      "Notes must be 500 characters or fewer.",
    );
    expect(() => normalizeDistractionNote(42)).toThrow("Notes must be text.");
  });

  it("splits interval rows and associated reason duration at local midnight", () => {
    const firstMidnight = new Date(2026, 10, 25).getTime();
    const nextMidnight = new Date(2026, 10, 26).getTime();
    const start = new Date(2026, 10, 25, 23, 30).getTime();
    const end = new Date(2026, 10, 26, 0, 30).getTime();
    const interval = createInterval("overnight", start, end);
    const logs = [
      createLog(interval.id, "phone-social"),
      createLog(interval.id, "messages-calls"),
    ];

    const firstDayRows = getIdleIntervalRowsForDay(
      [interval],
      logs,
      new Date(firstMidnight),
      end,
    );
    const nextDayRows = getIdleIntervalRowsForDay(
      [interval],
      logs,
      new Date(nextMidnight),
      end,
    );

    expect(firstDayRows[0]).toMatchObject({
      startAt: start,
      endAt: nextMidnight,
      durationSeconds: 30 * 60,
    });
    expect(nextDayRows[0]).toMatchObject({
      startAt: nextMidnight,
      endAt: end,
      durationSeconds: 30 * 60,
    });
    expect(
      getDistractionReasonSummary(
        [interval],
        logs,
        firstMidnight,
        nextMidnight,
        end,
      ),
    ).toEqual([
      {
        reasonCode: "phone-social",
        label: "Phone or social",
        occurrenceCount: 1,
        durationSeconds: 30 * 60,
      },
      {
        reasonCode: "messages-calls",
        label: "Messages or calls",
        occurrenceCount: 1,
        durationSeconds: 30 * 60,
      },
    ]);
  });

  it("uses now for open intervals and ignores non idle or unlogged intervals", () => {
    const start = new Date(2026, 10, 25, 12).getTime();
    const now = start + 75_000;
    const openIdle = createInterval("open-idle", start, null);
    const overrun = createInterval("overrun", start, null, "overrun");

    expect(
      getIdleIntervalRowsForDay([openIdle, overrun], [], new Date(start), now),
    ).toMatchObject([{ interval: openIdle, endAt: now, durationSeconds: 75 }]);
    expect(
      getDistractionReasonSummary(
        [openIdle, overrun],
        [createLog(overrun.id, "low-energy")],
        Number.NEGATIVE_INFINITY,
        now,
        now,
      ),
    ).toEqual([]);
  });
});
