import { render } from "@testing-library/react";
import { vi } from "vitest";

const mockUseFocusRing = vi.fn();
vi.mock("@/features/countdown-timer/hooks/useFocusRing", () => ({
  __esModule: true,
  default: () => mockUseFocusRing(),
}));

import BackgroundTrack from "@/features/countdown-timer/components/TimerDisplay/FocusRing/BackgroundTrack";

describe("BackgroundTrack", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockUseFocusRing.mockReturnValue({ radius: 150, CENTER: 172 });
  });

  it("renders the dim background ring by default", () => {
    const { container } = render(<BackgroundTrack />);

    const track = container.querySelector("circle");
    expect(track).toHaveClass("stroke-primary-content/25");
    expect(track).toHaveClass("text-primary");
  });

  it("brightens the stroke while active", () => {
    const { container } = render(<BackgroundTrack isActive />);

    const track = container.querySelector("circle");
    expect(track).toHaveClass("stroke-primary");
    expect(track).not.toHaveClass("stroke-primary-content/25");
  });
});
