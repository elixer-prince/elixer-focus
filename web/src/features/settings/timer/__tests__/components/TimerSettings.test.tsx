import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { vi } from "vitest";

// Mutable mock state for testing unsaved changes scenario
let mockDraftFocus = "25";
let mockDraftSessionCountLimit = "4";
let mockDraftShortBreak = "5";
let mockDraftLongBreak = "15";
let mockDraftIdleReminderDelay = "15";
const mockDraftTimerMode = "pomodoro";
const mockDraftAdaptiveBreakRatio = "0.3333333333333333";
const mockSetDraftFocus = vi.fn();
const mockSetDraftSessionCountLimit = vi.fn();
const mockSetDraftShortBreak = vi.fn();
const mockSetDraftLongBreak = vi.fn();
const mockSetDraftTimerMode = vi.fn();
const mockSetDraftAdaptiveBreakRatio = vi.fn();
const mockSetDraftIdleReminderDelay = vi.fn();

vi.mock("@/features/settings/timer/hooks/useTimerSettingsContext", () => ({
  useTimerSettingsContext: () => ({
    draftFocus: mockDraftFocus,
    draftSessionCountLimit: mockDraftSessionCountLimit,
    draftShortBreak: mockDraftShortBreak,
    draftLongBreak: mockDraftLongBreak,
    draftTimerMode: mockDraftTimerMode,
    draftAdaptiveBreakRatio: mockDraftAdaptiveBreakRatio,
    draftIdleReminderDelay: mockDraftIdleReminderDelay,
    setDraftFocus: mockSetDraftFocus,
    setDraftSessionCountLimit: mockSetDraftSessionCountLimit,
    setDraftShortBreak: mockSetDraftShortBreak,
    setDraftLongBreak: mockSetDraftLongBreak,
    setDraftTimerMode: mockSetDraftTimerMode,
    setDraftAdaptiveBreakRatio: mockSetDraftAdaptiveBreakRatio,
    setDraftIdleReminderDelay: mockSetDraftIdleReminderDelay,
  }),
}));

let mockFocusDuration = 25;
let mockShortBreakDuration = 5;
let mockLongBreakDuration = 15;

vi.mock("@/features/countdown-timer/stores/session-store", () => ({
  useAttributeSessionOverrun: () => true,
  useFocusDuration: () => mockFocusDuration,
  useShortBreakDuration: () => mockShortBreakDuration,
  useLongBreakDuration: () => mockLongBreakDuration,
  useIdleReminderDelay: () => 15,
  isValidIdleReminderDelay: (value: number) =>
    Number.isInteger(value) && value >= 5 && value <= 60 && value % 5 === 0,
  useSessionCountLimit: () => 4,
  useCurrentSessionType: () => "Focus",
  useSetFocusDuration: () => vi.fn(),
  useSetShortBreakDuration: () => vi.fn(),
  useSetLongBreakDuration: () => vi.fn(),
  useTimerMode: () => "pomodoro",
  useAdaptiveBreakRatio: () => 1 / 3,
  useSetTimerMode: () => vi.fn(),
  useSetAdaptiveBreakRatio: () => vi.fn(),
}));

vi.mock("@/features/countdown-timer/services/timer-coordinator", () => ({
  dispatchTimerCommand: vi.fn(),
}));

vi.mock("@/features/countdown-timer/stores/countdown-store", () => ({
  useTimerRunning: () => false,
  useTimerPaused: () => false,
  useSetStartTimeInMinutes: () => vi.fn(),
  useSetRemainingTimeInSeconds: () => vi.fn(),
  useAdaptiveBreakOverride: () => null,
}));

vi.mock("@/features/countdown-timer/hooks/useAutoSyncTimer", () => ({
  default: () => {},
}));

vi.mock("react-hot-toast", () => ({
  default: {
    success: vi.fn(),
    error: vi.fn(),
  },
}));

vi.mock("react-router", async (importOriginal) => {
  const actual = await importOriginal<typeof import("react-router")>();
  return {
    ...actual,
    useBlocker: () => ({
      state: "unblocked",
      proceed: vi.fn(),
      reset: vi.fn(),
    }),
  };
});

vi.mock("@/features/settings/timer/FocusContainer", () => ({
  default: () => <div data-testid="focus-container">Focus Input</div>,
}));

vi.mock("@/features/settings/timer/ShortBreakContainer", () => ({
  default: () => (
    <div data-testid="short-break-container">Short Break Input</div>
  ),
}));

vi.mock("@/features/settings/timer/LongBreakContainer", () => ({
  default: () => <div data-testid="long-break-container">Long Break Input</div>,
}));

import TimerSettings from "@/features/settings/timer/Index";

describe("TimerSettings", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockDraftFocus = "25";
    mockDraftSessionCountLimit = "4";
    mockDraftShortBreak = "5";
    mockDraftLongBreak = "15";
    mockDraftIdleReminderDelay = "15";
    mockFocusDuration = 25;
    mockShortBreakDuration = 5;
    mockLongBreakDuration = 15;
  });

  it("should render the page title", () => {
    render(<TimerSettings />);

    expect(screen.getByText("Timer Settings")).toBeInTheDocument();
  });

  it("should render the description text", () => {
    render(<TimerSettings />);

    expect(
      screen.getByText(
        /Choose Pomodoro or Adaptive sessions, or use Stopwatch as a standalone timer/i,
      ),
    ).toBeInTheDocument();
  });

  it("should render all three duration cards", () => {
    render(<TimerSettings />);

    expect(screen.getByTestId("focus-container")).toBeInTheDocument();
    expect(screen.getByTestId("short-break-container")).toBeInTheDocument();
    expect(screen.getByTestId("long-break-container")).toBeInTheDocument();
  });

  it("renders the focus session count in its own card", () => {
    render(<TimerSettings />);

    const countInput = screen.getByRole("spinbutton", {
      name: "Focus sessions before a long break",
    });
    const countCard = countInput.closest(".card");
    const focusCard = screen.getByText("Focus").closest(".card");

    expect(countCard).toBeInTheDocument();
    expect(countCard).not.toBe(focusCard);
  });

  it("renders the idle reminder delay with its allowed range and step", () => {
    render(<TimerSettings />);

    const delayInput = screen.getByRole("spinbutton", {
      name: "Reminder delay (minutes)",
    });

    expect(delayInput).toHaveValue(15);
    expect(delayInput).toHaveAttribute("min", "5");
    expect(delayInput).toHaveAttribute("max", "60");
    expect(delayInput).toHaveAttribute("step", "5");
  });

  it("should render the card labels", () => {
    render(<TimerSettings />);

    expect(screen.getByText("Focus")).toBeInTheDocument();
    expect(screen.getByText("Short Break")).toBeInTheDocument();
    expect(screen.getByText("Long Break")).toBeInTheDocument();
  });

  it("AC-1 offers Stopwatch as a labeled timer mode option", async () => {
    const user = userEvent.setup();
    render(<TimerSettings />);

    const modeSelect = screen.getByRole("combobox", { name: "Timer mode" });
    expect(modeSelect).toHaveValue("pomodoro");
    expect(screen.getByRole("option", { name: "Stopwatch" })).toBeVisible();

    await user.selectOptions(modeSelect, "stopwatch");

    expect(mockSetDraftTimerMode).toHaveBeenCalledWith("stopwatch");
  });

  it("keeps timer card content aligned to the top", () => {
    render(<TimerSettings />);

    const cardBodies = [
      "Focus",
      "Short Break",
      "Long Break",
      "Focus Cycle",
    ].map((label) => screen.getByText(label).parentElement);

    cardBodies.forEach((cardBody) => {
      expect(cardBody).toHaveClass("justify-start");
    });
  });

  it("should render the save button", () => {
    render(<TimerSettings />);

    expect(screen.getByText("Save changes")).toBeInTheDocument();
  });

  it("should disable save button when no unsaved changes", () => {
    render(<TimerSettings />);

    const saveButton = screen.getByText("Save changes");
    expect(saveButton).toBeDisabled();
  });

  it("should not show reset button when no unsaved changes", () => {
    render(<TimerSettings />);

    expect(screen.queryByText("Reset")).not.toBeInTheDocument();
  });

  it("should enable save button when there are unsaved changes", () => {
    // Set drafts to differ from store values
    mockDraftFocus = "30";

    render(<TimerSettings />);

    const saveButton = screen.getByText("Save changes");
    expect(saveButton).not.toBeDisabled();
  });

  it("should enable save when the focus session count changes", () => {
    mockDraftSessionCountLimit = "6";

    render(<TimerSettings />);

    expect(screen.getByText("Save changes")).not.toBeDisabled();
  });

  it("should show reset button when there are unsaved changes", () => {
    mockDraftFocus = "30";

    render(<TimerSettings />);

    expect(screen.getByText("Reset")).toBeInTheDocument();
  });

  it("should show unsaved changes warning when drafts differ", () => {
    mockDraftFocus = "30";

    render(<TimerSettings />);

    expect(screen.getByText("You have unsaved changes")).toBeInTheDocument();
  });

  it("should not show unsaved changes warning when drafts match", () => {
    render(<TimerSettings />);

    expect(
      screen.queryByText("You have unsaved changes"),
    ).not.toBeInTheDocument();
  });
});
