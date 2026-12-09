import { render } from "@testing-library/react";
import { vi } from "vitest";
import TimerDisplay from "@/features/countdown-timer/components/TimerDisplay/Index";

vi.mock(
  "@/features/countdown-timer/components/TimerDisplay/ClickableArea",
  () => ({
    default: () => null,
  }),
);
vi.mock(
  "@/features/countdown-timer/components/TimerDisplay/FocusRing/Index",
  () => ({
    default: () => null,
  }),
);
vi.mock(
  "@/features/countdown-timer/components/TimerDisplay/SessionCount",
  () => ({
    default: () => null,
  }),
);
vi.mock(
  "@/features/countdown-timer/components/TimerDisplay/CountdownSeconds",
  () => ({
    default: () => null,
  }),
);
vi.mock(
  "@/features/countdown-timer/components/TimerDisplay/CountdownMinutesAndSeconds",
  () => ({
    default: () => null,
  }),
);

describe("TimerDisplay", () => {
  it("allows the ring glow to extend beyond the display bounds", () => {
    const { container } = render(<TimerDisplay />);

    expect(container.querySelector(".timer-display")).toHaveClass(
      "overflow-visible",
    );
  });
});
