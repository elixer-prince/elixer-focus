import { renderHook, act } from "@testing-library/react";
import { vi } from "vitest";

vi.mock("react-hot-toast", () => ({
  default: {
    success: vi.fn(),
    error: vi.fn(),
  },
}));

const mockSetDraftFocus = vi.fn();
const mockSetDraftSessionCountLimit = vi.fn();
const mockSetDraftShortBreak = vi.fn();
const mockSetDraftLongBreak = vi.fn();
const mockSetDraftTimerMode = vi.fn();
const mockSetDraftAdaptiveBreakRatio = vi.fn();
const mockSetDraftIdleReminderDelay = vi.fn();
let mockTimerMode = "pomodoro";

vi.mock("@/features/settings/timer/hooks/useTimerSettingsContext", () => ({
  useTimerSettingsContext: () => ({
    draftFocus: "30",
    draftSessionCountLimit: "6",
    draftShortBreak: "8",
    draftLongBreak: "20",
    draftTimerMode: "pomodoro",
    draftAdaptiveBreakRatio: "0.3333333333333333",
    draftIdleReminderDelay: "20",
    setDraftFocus: mockSetDraftFocus,
    setDraftSessionCountLimit: mockSetDraftSessionCountLimit,
    setDraftShortBreak: mockSetDraftShortBreak,
    setDraftLongBreak: mockSetDraftLongBreak,
    setDraftTimerMode: mockSetDraftTimerMode,
    setDraftAdaptiveBreakRatio: mockSetDraftAdaptiveBreakRatio,
    setDraftIdleReminderDelay: mockSetDraftIdleReminderDelay,
  }),
}));

vi.mock("@/features/countdown-timer/stores/session-store", () => ({
  useFocusDuration: () => 25,
  useShortBreakDuration: () => 5,
  useLongBreakDuration: () => 15,
  useSessionCountLimit: () => 4,
  useTimerMode: () => mockTimerMode,
  useAdaptiveBreakRatio: () => 1 / 3,
  useIdleReminderDelay: () => 15,
}));

import toast from "react-hot-toast";
import useHandleReset from "@/features/settings/timer/hooks/useHandleReset";

describe("useHandleReset", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockTimerMode = "pomodoro";
  });

  it("should reset draft values to current store values", () => {
    const { result } = renderHook(() => useHandleReset());

    act(() => {
      result.current.handleReset();
    });

    expect(mockSetDraftFocus).toHaveBeenCalledWith("25");
    expect(mockSetDraftSessionCountLimit).toHaveBeenCalledWith("4");
    expect(mockSetDraftShortBreak).toHaveBeenCalledWith("5");
    expect(mockSetDraftLongBreak).toHaveBeenCalledWith("15");
    expect(mockSetDraftTimerMode).toHaveBeenCalledWith("pomodoro");
    expect(mockSetDraftIdleReminderDelay).toHaveBeenCalledWith("15");
  });

  it("resets the mode draft to the saved Stopwatch mode", () => {
    mockTimerMode = "stopwatch";
    const { result } = renderHook(() => useHandleReset());

    act(() => {
      result.current.handleReset();
    });

    expect(mockSetDraftTimerMode).toHaveBeenCalledWith("stopwatch");
  });

  it("should show a success toast on reset", () => {
    const { result } = renderHook(() => useHandleReset());

    act(() => {
      result.current.handleReset();
    });

    expect(toast.success).toHaveBeenCalledWith("Changes discarded");
  });
});
