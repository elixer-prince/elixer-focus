import { act, render } from "@testing-library/react";
import dayjs from "dayjs";
import { afterEach, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  activeTimerSnapshot: null as {
    status: "idle" | "running" | "paused";
    endsAt: string | null;
    pausedRemainingSeconds: number | null;
  } | null,
  timeFormat: "12h" as "12h" | "24h",
}));

vi.mock("@/features/countdown-timer/stores/countdown-store", () => ({
  useActiveTimerSnapshot: () => mocks.activeTimerSnapshot,
}));

vi.mock("@/stores/date", () => ({
  useTimeFormat: () => mocks.timeFormat,
}));

import CountdownEndTime from "@/features/countdown-timer/components/CountdownEndTime";

describe("CountdownEndTime", () => {
  afterEach(() => {
    vi.useRealTimers();
  });

  beforeEach(() => {
    mocks.activeTimerSnapshot = null;
    mocks.timeFormat = "12h";
  });

  it("shows the end time from the running timer snapshot", () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date(2026, 11, 8, 12, 0));
    const endTime = new Date(2026, 11, 8, 13, 30);
    const expectedTime = dayjs(endTime).format("hh:mm A");
    mocks.activeTimerSnapshot = {
      status: "running",
      endsAt: endTime.toISOString(),
      pausedRemainingSeconds: null,
    };

    const { container } = render(<CountdownEndTime />);

    expect(container.querySelector("time")).toHaveTextContent(
      `Ends at ${expectedTime}`,
    );
    expect(container.querySelector("time")).toHaveAttribute(
      "dateTime",
      endTime.toISOString(),
    );
  });

  it("shows and updates the end time while the timer is paused", () => {
    const now = new Date(2026, 11, 8, 12, 0);
    vi.useFakeTimers();
    vi.setSystemTime(now);
    mocks.activeTimerSnapshot = {
      status: "paused",
      endsAt: null,
      pausedRemainingSeconds: 10 * 60,
    };

    const { container } = render(<CountdownEndTime />);
    const endTime = container.querySelector("time");

    expect(endTime).toHaveTextContent("Ends at 12:10 PM");

    act(() => {
      vi.advanceTimersByTime(60_000);
    });

    expect(endTime).toHaveTextContent("Ends at 12:11 PM");
    expect(endTime).toHaveAttribute(
      "dateTime",
      new Date(2026, 11, 8, 12, 11).toISOString(),
    );
  });
});
