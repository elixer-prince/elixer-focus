import { render } from "@testing-library/react";
import { vi } from "vitest";

const mockUseFocusRing = vi.fn();
vi.mock("@/features/countdown-timer/hooks/useFocusRing", () => ({
  __esModule: true,
  default: () => mockUseFocusRing(),
}));

import EndDot from "@/features/countdown-timer/components/TimerDisplay/FocusRing/EndDot";

const defaultFocusRing = {
  radius: 150,
  angleDeg: 0,
  CENTER: 172,
};

describe("EndDot", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockUseFocusRing.mockReturnValue(defaultFocusRing);
  });

  it("should render a circle element", () => {
    const { container } = render(<EndDot />);

    const circle = container.querySelector("circle");
    expect(circle).toBeInTheDocument();
  });

  it("should rotate around the SVG view box center", () => {
    const { container } = render(<EndDot />);

    const circle = container.querySelector("circle");
    expect(circle).toHaveStyle({
      transformBox: "view-box",
      transformOrigin: "center",
      transition: "transform 1s linear",
    });
  });

  it("should apply fill-primary class", () => {
    const { container } = render(<EndDot />);

    const circle = container.querySelector("circle");
    const classes = circle?.getAttribute("class") || "";
    expect(classes).toContain("fill-primary");
  });

  it("should position the dot at the correct location", () => {
    const { container } = render(<EndDot />);

    const circle = container.querySelector("circle");
    // cx = CENTER + radius = 172 + 150 = 322
    expect(circle).toHaveAttribute("cx", "322");
    expect(circle).toHaveAttribute("cy", "172");
    expect(circle).toHaveAttribute("r", "12");
  });

  it("should apply rotation transform from hook", () => {
    const { container } = render(<EndDot />);

    const circle = container.querySelector("circle");
    expect(circle).toHaveStyle("transform: rotate(0deg)");
  });

  describe("with different angle values", () => {
    it("should update rotation when angleDeg changes", () => {
      mockUseFocusRing.mockReturnValue({
        ...defaultFocusRing,
        angleDeg: -180,
      });

      const { container } = render(<EndDot />);

      const circle = container.querySelector("circle");
      expect(circle).toHaveStyle("transform: rotate(-180deg)");
    });
  });
});
