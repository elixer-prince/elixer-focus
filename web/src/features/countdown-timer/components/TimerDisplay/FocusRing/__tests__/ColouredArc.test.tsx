import { render } from "@testing-library/react";
import { vi } from "vitest";

const mockUseFocusRing = vi.fn();
vi.mock("@/features/countdown-timer/hooks/useFocusRing", () => ({
  __esModule: true,
  default: () => mockUseFocusRing(),
}));

import ColouredArc from "@/features/countdown-timer/components/TimerDisplay/FocusRing/ColouredArc";

const defaultFocusRing = {
  radius: 150,
  dashoffset: 0,
  circumference: 942,
  CENTER: 172,
};

describe("ColouredArc", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockUseFocusRing.mockReturnValue(defaultFocusRing);
  });

  it("should render a circle element", () => {
    const { container } = render(<ColouredArc />);

    const circle = container.querySelector("circle");
    expect(circle).toBeInTheDocument();
  });

  it("should apply stroke-primary and stroke-8 classes", () => {
    const { container } = render(<ColouredArc />);

    const circle = container.querySelector("circle");
    const classes = circle?.getAttribute("class") || "";
    expect(classes).toContain("stroke-primary");
    expect(classes).toContain("stroke-8");
  });

  it("should set correct circle attributes from hook", () => {
    const { container } = render(<ColouredArc />);

    const circle = container.querySelector("circle");
    expect(circle).toHaveAttribute("cx", "172");
    expect(circle).toHaveAttribute("cy", "172");
    expect(circle).toHaveAttribute("r", "150");
  });
});
