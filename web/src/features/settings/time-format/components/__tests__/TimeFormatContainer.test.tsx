import { render, screen } from "@testing-library/react";
import TimeFormatContainer from "@/features/settings/time-format/components/TimeFormatContainer";

vi.mock("@/stores/date", () => ({
  useTimeFormat: () => "12h",
  useSetTimeFormat: () => vi.fn(),
}));

describe("TimeFormatContainer", () => {
  it("renders both format options", () => {
    render(<TimeFormatContainer />);

    expect(screen.getByText("12 Hour (AM/PM)")).toBeInTheDocument();
    expect(screen.getByText("24 Hour")).toBeInTheDocument();
  });

  it("shows the correct description for each format", () => {
    render(<TimeFormatContainer />);

    expect(screen.getByText("Example: 02:30:45 PM")).toBeInTheDocument();
    expect(screen.getByText("Example: 14:30:45")).toBeInTheDocument();
  });

  it("shows 12h as selected by default", () => {
    render(<TimeFormatContainer />);

    const radioInputs = screen.getAllByRole("radio");
    expect(radioInputs).toHaveLength(2);
    expect(radioInputs[0]).toBeChecked();
    expect(radioInputs[1]).not.toBeChecked();
  });
});
