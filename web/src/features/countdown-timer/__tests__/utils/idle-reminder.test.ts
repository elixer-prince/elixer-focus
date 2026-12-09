import { getVisibleAwakeMilliseconds } from "@/features/countdown-timer/utils/idle-reminder";
import type { SleepScheduleSettings } from "@/features/sleep-schedule/types/sleep-schedule";

const sleepSchedule: SleepScheduleSettings = {
  wakeTime: "07:00",
  targetSleepDurationMinutes: 480,
  bedTimeOverride: null,
};

describe("idle reminder awake time", () => {
  it("counts only awake time across a planned sleep interval", () => {
    const fromAt = new Date(2026, 10, 25, 22, 30).getTime();
    const toAt = new Date(2026, 10, 26, 7, 30).getTime();

    expect(getVisibleAwakeMilliseconds(fromAt, toAt, sleepSchedule)).toBe(
      60 * 60 * 1_000,
    );
  });

  it("counts no time during planned sleep", () => {
    const fromAt = new Date(2026, 10, 25, 23).getTime();
    const toAt = new Date(2026, 10, 26, 7).getTime();

    expect(getVisibleAwakeMilliseconds(fromAt, toAt, sleepSchedule)).toBe(0);
  });

  it.each([
    { ...sleepSchedule, wakeTime: null },
    { ...sleepSchedule, wakeTime: "25:00" },
  ])(
    "counts all visible time when the sleep plan is unavailable",
    (settings) => {
      const fromAt = new Date(2026, 10, 25, 22).getTime();
      const toAt = new Date(2026, 10, 26, 7).getTime();

      expect(getVisibleAwakeMilliseconds(fromAt, toAt, settings)).toBe(
        toAt - fromAt,
      );
    },
  );

  it("ignores empty or invalid time ranges", () => {
    expect(getVisibleAwakeMilliseconds(10, 10, sleepSchedule)).toBe(0);
    expect(getVisibleAwakeMilliseconds(20, 10, sleepSchedule)).toBe(0);
  });
});
