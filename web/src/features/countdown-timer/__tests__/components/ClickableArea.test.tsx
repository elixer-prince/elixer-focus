import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { vi } from "vitest";

const { mockDispatchTimerCommand, mockStartCountdown, mockPauseCountdown } =
  vi.hoisted(() => ({
    mockDispatchTimerCommand: vi.fn(),
    mockStartCountdown: vi.fn(),
    mockPauseCountdown: vi.fn(),
  }));

vi.mock("@/features/countdown-timer/services/timer-coordinator", () => ({
  dispatchTimerCommand: mockDispatchTimerCommand,
}));

vi.mock("@/features/countdown-timer/hooks/useStartCountdown", () => ({
  default: () => ({ startCountdownWithSound: mockStartCountdown }),
}));

vi.mock("@/features/countdown-timer/hooks/usePauseCountdown", () => ({
  default: () => ({ pauseCountdown: mockPauseCountdown }),
}));

vi.mock("@/features/countdown-timer/hooks/useStopwatchCommand", () => ({
  default: () => mockDispatchTimerCommand,
}));

import ClickableArea from "@/features/countdown-timer/components/TimerDisplay/ClickableArea";
import {
  createIdleStopwatchState,
  useCountdownTimerStore,
} from "@/features/countdown-timer/stores/countdown-store";
import { useSessionStore } from "@/features/countdown-timer/stores/session-store";

const setStopwatchStatus = (
  status: "idle" | "running" | "paused" | "stopped",
) => {
  useSessionStore.setState({ timerMode: "stopwatch" });
  useCountdownTimerStore.setState({
    stopwatchState: { ...createIdleStopwatchState(), status },
  });
};

describe("ClickableArea in Stopwatch mode", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    setStopwatchStatus("idle");
  });

  it.each([
    ["idle", "Start stopwatch", "stopwatch-start"],
    ["running", "Pause stopwatch", "stopwatch-pause"],
    ["paused", "Resume stopwatch", "stopwatch-resume"],
  ] as const)(
    "clicking while %s dispatches %s",
    async (status, label, command) => {
      const user = userEvent.setup();
      setStopwatchStatus(status);
      render(<ClickableArea />);

      await user.click(screen.getByRole("button", { name: label }));

      expect(mockDispatchTimerCommand).toHaveBeenCalledWith({ type: command });
      expect(mockStartCountdown).not.toHaveBeenCalled();
      expect(mockPauseCountdown).not.toHaveBeenCalled();
    },
  );

  it("does not make a stopped Stopwatch clickable", () => {
    setStopwatchStatus("stopped");
    render(<ClickableArea />);

    expect(
      screen.getByRole("button", { name: "Stopwatch is stopped" }),
    ).toBeDisabled();
  });
});
