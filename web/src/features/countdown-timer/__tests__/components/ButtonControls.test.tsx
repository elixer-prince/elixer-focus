import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { vi } from "vitest";

const { mockDispatchTimerCommand } = vi.hoisted(() => ({
  mockDispatchTimerCommand: vi.fn(),
}));

vi.mock("@/features/countdown-timer/services/timer-coordinator", () => ({
  dispatchTimerCommand: mockDispatchTimerCommand,
}));

vi.mock("@/features/countdown-timer/hooks/useStopwatchCommand", () => ({
  default: () => mockDispatchTimerCommand,
}));

vi.mock("@/components/confirm/useConfirm", () => ({
  default: () => vi.fn().mockResolvedValue(true),
}));

import ButtonControls from "@/features/countdown-timer/components/ButtonControls/Index";
import {
  createIdleStopwatchState,
  useCountdownTimerStore,
} from "@/features/countdown-timer/stores/countdown-store";
import { useSessionHistoryStore } from "@/features/countdown-timer/stores/session-history-store";
import { useSessionStore } from "@/features/countdown-timer/stores/session-store";

const setStopwatchStatus = (
  status: "idle" | "running" | "paused" | "stopped",
) => {
  useSessionStore.setState({ timerMode: "stopwatch" });
  useCountdownTimerStore.setState({
    stopwatchState: { ...createIdleStopwatchState(), status },
  });
  useSessionHistoryStore.setState({ lastCompletedSession: null });
};

describe("ButtonControls in Stopwatch mode", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    setStopwatchStatus("idle");
  });

  it("shows Start while idle and sends the Start command", async () => {
    const user = userEvent.setup();
    render(<ButtonControls />);

    await user.click(screen.getByRole("button", { name: "Start stopwatch" }));

    expect(mockDispatchTimerCommand).toHaveBeenCalledWith({
      type: "stopwatch-start",
    });
    expect(
      screen.queryByRole("button", { name: "Skip" }),
    ).not.toBeInTheDocument();
    expect(
      screen.queryByRole("button", { name: "End focus" }),
    ).not.toBeInTheDocument();
  });

  it("shows Pause and Stop while running", () => {
    setStopwatchStatus("running");
    render(<ButtonControls />);

    expect(
      screen.getByRole("button", { name: "Pause stopwatch" }),
    ).toBeVisible();
    expect(
      screen.getByRole("button", { name: "Stop stopwatch" }),
    ).toBeVisible();
    expect(
      screen.queryByRole("button", { name: "Start stopwatch" }),
    ).not.toBeInTheDocument();
  });

  it("shows Resume, Stop, and Reset while paused", () => {
    setStopwatchStatus("paused");
    render(<ButtonControls />);

    expect(
      screen.getByRole("button", { name: "Resume stopwatch" }),
    ).toBeVisible();
    expect(
      screen.getByRole("button", { name: "Stop stopwatch" }),
    ).toBeVisible();
    expect(
      screen.getByRole("button", { name: "Reset stopwatch" }),
    ).toBeVisible();
  });

  it("locks a stopped run until Reset", async () => {
    const user = userEvent.setup();
    setStopwatchStatus("stopped");
    render(<ButtonControls />);

    expect(
      screen.queryByRole("button", { name: "Start stopwatch" }),
    ).not.toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Reset stopwatch" }));

    expect(mockDispatchTimerCommand).toHaveBeenCalledWith({
      type: "stopwatch-reset",
    });
  });
});
