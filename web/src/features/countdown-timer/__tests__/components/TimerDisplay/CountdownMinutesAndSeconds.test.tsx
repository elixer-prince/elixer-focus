import { act, render, screen } from "@testing-library/react";
import { vi } from "vitest";

vi.mock("@/features/countdown-timer/hooks/useHandleCountdownState", () => ({
  default: () => ({ isEndingSoon: false }),
}));

vi.mock("@/components/confirm/useConfirm", () => ({
  default: () => vi.fn().mockResolvedValue(true),
}));

import CountdownMinutesAndSeconds from "@/features/countdown-timer/components/TimerDisplay/CountdownMinutesAndSeconds";
import CountdownDisplay from "@/features/countdown-timer/components/TimerDisplay/Index";
import { useCountdownTimerStore } from "@/features/countdown-timer/stores/countdown-store";
import { useSessionStore } from "@/features/countdown-timer/stores/session-store";

describe("CountdownMinutesAndSeconds in Stopwatch mode", () => {
  afterEach(() => {
    vi.useRealTimers();
  });

  it("shows elapsed time and advances while running", () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date(10_000));
    useSessionStore.setState({ timerMode: "stopwatch" });
    useCountdownTimerStore.setState({
      stopwatchState: {
        status: "running",
        elapsedMilliseconds: 5_000,
        segmentStartedAt: new Date(10_000).toISOString(),
        resumeOnModeReturn: false,
        resumeCountdownOnReturn: false,
      },
    });

    render(<CountdownMinutesAndSeconds />);
    const elapsedTime = screen.getByRole("timer", {
      name: "Stopwatch elapsed time",
    });
    expect(elapsedTime).toHaveTextContent("00:05");

    act(() => {
      vi.advanceTimersByTime(1_000);
    });

    expect(elapsedTime).toHaveTextContent("00:06");
  });

  it("holds the elapsed value when paused", () => {
    vi.useFakeTimers();
    useSessionStore.setState({ timerMode: "stopwatch" });
    useCountdownTimerStore.setState({
      stopwatchState: {
        status: "paused",
        elapsedMilliseconds: 61_250,
        segmentStartedAt: null,
        resumeOnModeReturn: false,
        resumeCountdownOnReturn: false,
      },
    });

    render(<CountdownMinutesAndSeconds />);
    const elapsedTime = screen.getByRole("timer", {
      name: "Stopwatch elapsed time",
    });
    expect(elapsedTime).toHaveTextContent("01:01");

    act(() => {
      vi.advanceTimersByTime(5_000);
    });

    expect(elapsedTime).toHaveTextContent("01:01");
  });

  it("shows a direct Start control and removes countdown-only labels", () => {
    vi.useFakeTimers();
    useSessionStore.setState({ timerMode: "stopwatch" });
    useCountdownTimerStore.setState({
      stopwatchState: {
        status: "idle",
        elapsedMilliseconds: 0,
        segmentStartedAt: null,
        resumeOnModeReturn: false,
        resumeCountdownOnReturn: false,
      },
    });

    render(<CountdownDisplay />);

    expect(
      screen.getByRole("timer", { name: "Stopwatch elapsed time" }),
    ).toBeVisible();
    expect(
      screen.getByRole("button", { name: "Start stopwatch" }),
    ).toBeVisible();
    expect(screen.queryByText("seconds")).not.toBeInTheDocument();
  });
});
