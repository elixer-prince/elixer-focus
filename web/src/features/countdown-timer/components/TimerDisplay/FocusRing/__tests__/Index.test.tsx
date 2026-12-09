import { render } from "@testing-library/react";
import { vi } from "vitest";

const mockUseTimerRunning = vi.fn();
const mockUseTimerPaused = vi.fn();
const mockUseStopwatchState = vi.fn();
const mockUseTimerMode = vi.fn();
vi.mock("@/features/countdown-timer/stores/countdown-store", () => ({
  useTimerRunning: () => mockUseTimerRunning(),
  useTimerPaused: () => mockUseTimerPaused(),
  useStopwatchState: () => mockUseStopwatchState(),
}));
vi.mock("@/features/countdown-timer/stores/session-store", () => ({
  useTimerMode: () => mockUseTimerMode(),
}));

vi.mock(
  "@/features/countdown-timer/components/TimerDisplay/FocusRing/BackgroundTrack",
  () => ({
    default: ({ isActive }: { isActive?: boolean }) => (
      <circle data-testid="background-track" data-active={isActive} />
    ),
  }),
);

vi.mock(
  "@/features/countdown-timer/components/TimerDisplay/FocusRing/ColouredArc",
  () => ({
    __esModule: true,
    default: () => <circle data-testid="coloured-arc" />,
  }),
);

vi.mock(
  "@/features/countdown-timer/components/TimerDisplay/FocusRing/EndDot",
  () => ({
    __esModule: true,
    default: () => <circle data-testid="end-dot" />,
  }),
);

import FocusRing from "@/features/countdown-timer/components/TimerDisplay/FocusRing/Index";

const getGlowWrapper = (container: HTMLElement) =>
  container.querySelector(".focus-ring-glow");

describe("FocusRing", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockUseTimerMode.mockReturnValue("pomodoro");
    mockUseStopwatchState.mockReturnValue({ status: "idle" });
  });

  describe("pulse logic", () => {
    it("should not pulse when timer is stopped", () => {
      mockUseTimerRunning.mockReturnValue(false);
      mockUseTimerPaused.mockReturnValue(true);

      const { container } = render(<FocusRing />);

      const glow = getGlowWrapper(container);
      expect(glow).not.toHaveClass("focus-ring-pulse");
      expect(glow).toHaveStyle("filter: drop-shadow(0 0 0.25rem currentColor)");
    });

    it("should not pulse when timer is paused", () => {
      mockUseTimerRunning.mockReturnValue(true);
      mockUseTimerPaused.mockReturnValue(true);

      const { container } = render(<FocusRing />);

      const glow = getGlowWrapper(container);
      expect(glow).not.toHaveClass("focus-ring-pulse");
      expect(glow).toHaveStyle("filter: drop-shadow(0 0 0.25rem currentColor)");
    });

    it("should pulse on the glow wrapper when timer is running and not paused", () => {
      mockUseTimerRunning.mockReturnValue(true);
      mockUseTimerPaused.mockReturnValue(false);

      const { container } = render(<FocusRing />);

      const glow = getGlowWrapper(container);
      expect(glow).toHaveClass("focus-ring-pulse");
      expect(glow).not.toHaveStyle(
        "filter: drop-shadow(0 0 0.25rem currentColor)",
      );
    });

    it("uses only an ambient ring while Stopwatch is selected", () => {
      mockUseTimerMode.mockReturnValue("stopwatch");
      mockUseStopwatchState.mockReturnValue({ status: "running" });

      const { getByTestId, queryByTestId, container } = render(<FocusRing />);

      expect(getGlowWrapper(container)).toHaveClass("focus-ring-pulse");
      expect(getByTestId("background-track")).toHaveAttribute(
        "data-active",
        "true",
      );
      expect(queryByTestId("coloured-arc")).not.toBeInTheDocument();
      expect(queryByTestId("end-dot")).not.toBeInTheDocument();
    });

    it("keeps the Stopwatch ring lit with a static glow when it is paused", () => {
      mockUseTimerMode.mockReturnValue("stopwatch");
      mockUseStopwatchState.mockReturnValue({ status: "paused" });

      const { getByTestId, container } = render(<FocusRing />);

      const glow = getGlowWrapper(container);
      expect(glow).not.toHaveClass("focus-ring-pulse");
      expect(glow).toHaveStyle("filter: drop-shadow(0 0 0.4rem currentColor)");
      expect(getByTestId("background-track")).toHaveAttribute(
        "data-active",
        "true",
      );
    });

    it.each(["idle", "stopped"] as const)(
      "keeps the Stopwatch ring lit with a static glow when it is %s",
      (status) => {
        mockUseTimerMode.mockReturnValue("stopwatch");
        mockUseStopwatchState.mockReturnValue({ status });

        const { getByTestId, container } = render(<FocusRing />);

        const glow = getGlowWrapper(container);
        expect(glow).not.toHaveClass("focus-ring-pulse");
        expect(glow).toHaveStyle(
          "filter: drop-shadow(0 0 0.4rem currentColor)",
        );
        expect(getByTestId("background-track")).toHaveAttribute(
          "data-active",
          "true",
        );
      },
    );
  });

  describe("structure", () => {
    beforeEach(() => {
      mockUseTimerRunning.mockReturnValue(false);
      mockUseTimerPaused.mockReturnValue(true);
    });

    it("should render an SVG with correct viewBox", () => {
      const { container } = render(<FocusRing />);

      const svg = container.querySelector("svg");
      expect(svg).toBeInTheDocument();
      expect(svg).toHaveAttribute("viewBox", "0 0 344 344");
    });

    it("allows the ring glow to extend beyond the svg viewport", () => {
      const { container } = render(<FocusRing />);

      expect(container.querySelector("svg")).toHaveClass("overflow-visible");
    });

    it("should render all three ring elements", () => {
      const { getByTestId } = render(<FocusRing />);

      expect(getByTestId("background-track")).toBeInTheDocument();
      expect(getByTestId("coloured-arc")).toBeInTheDocument();
      expect(getByTestId("end-dot")).toBeInTheDocument();
    });

    it("keeps the dim track outside the glow wrapper", () => {
      const { container, getByTestId } = render(<FocusRing />);

      const glow = getGlowWrapper(container);
      expect(glow).not.toContainElement(getByTestId("background-track"));
      expect(glow).toContainElement(getByTestId("coloured-arc"));
      expect(glow).toContainElement(getByTestId("end-dot"));
    });

    it("should apply focus-ring class to the SVG", () => {
      const { container } = render(<FocusRing />);

      const svg = container.querySelector("svg");
      expect(svg).toHaveAttribute(
        "class",
        expect.stringContaining("focus-ring"),
      );
    });
  });
});
