import { render, screen } from "@testing-library/react";
import { vi } from "vitest";

vi.mock("@/features/countdown-timer/hooks/useHandleCountdownState", () => ({
  default: () => ({ isEndingSoon: false }),
}));

import CountdownSeconds from "@/features/countdown-timer/components/TimerDisplay/CountdownSeconds";
import { useCountdownTimerStore } from "@/features/countdown-timer/stores/countdown-store";

describe("CountdownSeconds", () => {
  it("rounds floating point residue to the nearest second", () => {
    useCountdownTimerStore.setState({
      remainingTimeInSeconds: 1017.999999999,
    });

    render(<CountdownSeconds />);

    expect(screen.getByText("1018")).toBeInTheDocument();
  });
});
