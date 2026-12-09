import dayjs from "dayjs";
import { formatTimerEndTime } from "@/features/countdown-timer/utils/format-timer-end-time";

describe("formatTimerEndTime", () => {
  it("formats an end time in the selected 12 hour format", () => {
    const now = new Date(2026, 11, 8, 12, 0);
    const endTime = new Date(2026, 11, 8, 13, 30);
    const expectedTime = dayjs(endTime).format("hh:mm A");

    expect(formatTimerEndTime(endTime.toISOString(), "12h", now)).toBe(
      `Ends at ${expectedTime}`,
    );
  });

  it("formats an end time in the selected 24 hour format", () => {
    const now = new Date(2026, 11, 8, 12, 0);
    const endTime = new Date(2026, 11, 8, 13, 30);
    const expectedTime = dayjs(endTime).format("HH:mm");

    expect(formatTimerEndTime(endTime.toISOString(), "24h", now)).toBe(
      `Ends at ${expectedTime}`,
    );
  });

  it("includes the local date when the session ends on another day", () => {
    const now = new Date(2026, 11, 8, 23, 30);
    const endTime = new Date(2026, 11, 9, 0, 30);
    const expectedDate = dayjs(endTime).format("MMM D");
    const expectedTime = dayjs(endTime).format("hh:mm A");

    expect(formatTimerEndTime(endTime.toISOString(), "12h", now)).toBe(
      `Ends ${expectedDate} at ${expectedTime}`,
    );
  });

  it("returns null for an invalid end timestamp", () => {
    expect(formatTimerEndTime("not a date", "12h")).toBeNull();
  });
});
