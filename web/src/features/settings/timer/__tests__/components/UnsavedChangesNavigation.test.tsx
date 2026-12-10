import { act, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { createMemoryRouter, RouterProvider } from "react-router";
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

vi.mock(
  "@/features/countdown-timer/stores/session-store",
  async (importOriginal) => {
    const actual =
      await importOriginal<
        typeof import("@/features/countdown-timer/stores/session-store")
      >();
    return {
      ...actual,
      useAttributeSessionOverrun: () => true,
      useFocusDuration: () => mockFocusDuration,
      useShortBreakDuration: () => mockShortBreakDuration,
      useLongBreakDuration: () => mockLongBreakDuration,
      useSessionCountLimit: () => 4,
      useCurrentSessionType: () => "Focus",
      useSetFocusDuration: () => vi.fn(),
      useSetShortBreakDuration: () => vi.fn(),
      useSetLongBreakDuration: () => vi.fn(),
      useTimerMode: () => "pomodoro",
      useAdaptiveBreakRatio: () => 1 / 3,
      useIdleReminderDelay: () => 15,
      useSetTimerMode: () => vi.fn(),
      useSetAdaptiveBreakRatio: () => vi.fn(),
      useSetIdleReminderDelay: () => vi.fn(),
    };
  },
);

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

import TimerSettings from "@/features/settings/timer/Index";

const renderWithRouter = () => {
  const router = createMemoryRouter(
    [
      { path: "/settings/timer", element: <TimerSettings /> },
      { path: "/other", element: <div>Other page</div> },
    ],
    { initialEntries: ["/settings/timer"] },
  );
  render(<RouterProvider router={router} />);
  return router;
};

describe("TimerSettings unsaved changes navigation guard", () => {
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

  it("allows navigation when there are no unsaved changes", async () => {
    const router = renderWithRouter();

    await act(async () => {
      await router.navigate("/other");
    });

    expect(screen.getByText("Other page")).toBeInTheDocument();
  });

  it("blocks navigation and asks for confirmation when drafts differ", async () => {
    mockDraftFocus = "30";
    const router = renderWithRouter();

    await act(async () => {
      await router.navigate("/other");
    });

    expect(
      screen.getByText(/You have unsaved timer settings/i),
    ).toBeInTheDocument();
    expect(screen.getByText("Timer Settings")).toBeInTheDocument();
    expect(screen.queryByText("Other page")).not.toBeInTheDocument();
  });

  it("stays on the page when the user chooses Stay", async () => {
    mockDraftFocus = "30";
    const user = userEvent.setup();
    const router = renderWithRouter();

    await act(async () => {
      await router.navigate("/other");
    });

    await user.click(screen.getByRole("button", { name: "Stay" }));

    expect(screen.getByText("Timer Settings")).toBeInTheDocument();
    expect(screen.queryByText("Other page")).not.toBeInTheDocument();
  });

  it("navigates away when the user chooses Leave anyway", async () => {
    mockDraftFocus = "30";
    const user = userEvent.setup();
    const router = renderWithRouter();

    await act(async () => {
      await router.navigate("/other");
    });

    await user.click(screen.getByRole("button", { name: "Leave anyway" }));

    expect(screen.getByText("Other page")).toBeInTheDocument();
  });
});
