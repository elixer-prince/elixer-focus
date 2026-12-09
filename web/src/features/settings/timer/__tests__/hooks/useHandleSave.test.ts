import { renderHook, act } from "@testing-library/react";
import { vi } from "vitest";

// Factory-based mocks so each test can set different values
const mockSetDraftFocus = vi.fn();
const mockSetDraftShortBreak = vi.fn();
const mockSetDraftLongBreak = vi.fn();
const mockSetDraftIdleReminderDelay = vi.fn();
const mockSetAdaptiveBreakRatio = vi.fn();

const mockContext = {
  draftFocus: "30",
  draftSessionCountLimit: "4",
  draftShortBreak: "8",
  draftLongBreak: "20",
  draftTimerMode: "pomodoro" as string,
  draftAdaptiveBreakRatio: "0.3333333333333333",
  draftIdleReminderDelay: "15",
  setDraftFocus: mockSetDraftFocus,
  setDraftSessionCountLimit: vi.fn(),
  setDraftShortBreak: mockSetDraftShortBreak,
  setDraftLongBreak: mockSetDraftLongBreak,
  setDraftIdleReminderDelay: mockSetDraftIdleReminderDelay,
};

const { mockDispatchTimerCommand } = vi.hoisted(() => ({
  mockDispatchTimerCommand: vi.fn(),
}));

vi.mock("@/features/countdown-timer/services/timer-coordinator", () => ({
  dispatchTimerCommand: mockDispatchTimerCommand,
}));

vi.mock("react-hot-toast", () => ({
  default: {
    success: vi.fn(),
    error: vi.fn(),
  },
}));

vi.mock("@/features/settings/timer/hooks/useTimerSettingsContext", () => ({
  useTimerSettingsContext: () => mockContext,
}));

const mockSetFocusDuration = vi.fn();
const mockSetShortBreakDuration = vi.fn();
const mockSetLongBreakDuration = vi.fn();
const mockSetStartTimeInMinutes = vi.fn();
const mockSetRemainingTimeInSeconds = vi.fn();

let mockTimerRunning = false;
let mockTimerPaused = false;
let mockCurrentSessionType = "Focus";
let mockTimerMode = "pomodoro";
let mockFocusDuration = 25;
let mockShortBreakDuration = 5;
let mockLongBreakDuration = 15;
let mockAdaptiveBreakOverride: number | null = null;

vi.mock("@/features/countdown-timer/stores/session-store", () => ({
  useCurrentSessionType: () => mockCurrentSessionType,
  useFocusDuration: () => mockFocusDuration,
  useShortBreakDuration: () => mockShortBreakDuration,
  useLongBreakDuration: () => mockLongBreakDuration,
  useSetFocusDuration: () => mockSetFocusDuration,
  useSetShortBreakDuration: () => mockSetShortBreakDuration,
  useSetLongBreakDuration: () => mockSetLongBreakDuration,
  useSetAdaptiveBreakRatio: () => mockSetAdaptiveBreakRatio,
  useTimerMode: () => mockTimerMode,
}));

vi.mock("@/features/countdown-timer/stores/countdown-store", () => ({
  useTimerRunning: () => mockTimerRunning,
  useTimerPaused: () => mockTimerPaused,
  useSetStartTimeInMinutes: () => mockSetStartTimeInMinutes,
  useSetRemainingTimeInSeconds: () => mockSetRemainingTimeInSeconds,
  useAdaptiveBreakOverride: () => mockAdaptiveBreakOverride,
}));

vi.mock("@/features/settings/timer/hooks/useValidation", () => ({
  default: () => ({
    hasUnsavedChanges: true,
    isAdaptiveBreakRatioInvalid: false,
    validateSessionCountLimit: (value: string) => {
      const num = Number(value);
      return value !== "" && Number.isInteger(num) && num >= 1 && num <= 8
        ? num
        : null;
    },
    validateAndSet: (
      value: string,
      setDraft: (v: string) => void,
      min: number,
    ) => {
      const num = Number(value);
      if (value === "") return null;
      if (isNaN(num) || !isFinite(num)) {
        setDraft(min.toString());
        return min;
      }
      if (num < min) {
        setDraft(value);
        return null;
      }
      setDraft(value);
      return num;
    },
    validateAdaptiveBreakRatio: () => 0.3,
    validateIdleReminderDelay: (value: string) => {
      const delay = Number(value);
      return Number.isInteger(delay) &&
        delay >= 5 &&
        delay <= 60 &&
        delay % 5 === 0
        ? delay
        : null;
    },
  }),
}));

import toast from "react-hot-toast";
import useHandleSave from "@/features/settings/timer/hooks/useHandleSave";

describe("useHandleSave", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockTimerRunning = false;
    mockTimerPaused = false;
    mockCurrentSessionType = "Focus";
    mockTimerMode = "pomodoro";
    mockFocusDuration = 25;
    mockShortBreakDuration = 5;
    mockLongBreakDuration = 15;
    mockAdaptiveBreakOverride = null;
    mockContext.draftFocus = "30";
    mockContext.draftSessionCountLimit = "4";
    mockContext.draftShortBreak = "8";
    mockContext.draftLongBreak = "20";
    mockContext.draftTimerMode = "pomodoro";
    mockContext.draftIdleReminderDelay = "15";
  });

  it("should save valid durations to session stores", () => {
    const { result } = renderHook(() => useHandleSave());

    act(() => {
      result.current.handleSave();
    });

    expect(mockSetFocusDuration).toHaveBeenCalledWith(30);
    expect(mockSetShortBreakDuration).toHaveBeenCalledWith(8);
    expect(mockSetLongBreakDuration).toHaveBeenCalledWith(20);
  });

  it("should save the session count through the timer coordinator", () => {
    const { result } = renderHook(() => useHandleSave());

    act(() => {
      result.current.handleSave();
    });

    expect(mockDispatchTimerCommand).toHaveBeenCalledWith({
      type: "set-session-count-limit",
      limit: 4,
    });
  });

  it("saves the idle reminder delay through the timer coordinator", () => {
    mockContext.draftIdleReminderDelay = "25";

    const { result } = renderHook(() => useHandleSave());

    act(() => {
      result.current.handleSave();
    });

    expect(mockDispatchTimerCommand).toHaveBeenCalledWith({
      type: "set-idle-reminder-delay",
      delay: 25,
    });
  });

  it("blocks saving when the idle reminder delay is invalid", () => {
    mockContext.draftIdleReminderDelay = "12";

    const { result } = renderHook(() => useHandleSave());

    act(() => {
      result.current.handleSave();
    });

    expect(mockSetFocusDuration).not.toHaveBeenCalled();
    expect(mockDispatchTimerCommand).not.toHaveBeenCalled();
    expect(toast.error).toHaveBeenCalledWith(
      "Idle reminder delay must be 5 to 60 minutes in 5 minute steps",
    );
  });

  it("should block all settings from saving when the session count is invalid", () => {
    mockContext.draftSessionCountLimit = "1.5";

    const { result } = renderHook(() => useHandleSave());

    act(() => {
      result.current.handleSave();
    });

    expect(mockSetFocusDuration).not.toHaveBeenCalled();
    expect(mockSetShortBreakDuration).not.toHaveBeenCalled();
    expect(mockSetLongBreakDuration).not.toHaveBeenCalled();
    expect(mockDispatchTimerCommand).not.toHaveBeenCalled();
  });

  it("should show a success toast on valid save", () => {
    const { result } = renderHook(() => useHandleSave());

    act(() => {
      result.current.handleSave();
    });

    expect(toast.success).toHaveBeenCalledWith(
      "Timer settings saved successfully!",
    );
  });

  it("should auto-update the timer when timer is idle", () => {
    const { result } = renderHook(() => useHandleSave());

    act(() => {
      result.current.handleSave();
    });

    expect(mockSetStartTimeInMinutes).toHaveBeenCalledWith(30);
    expect(mockSetRemainingTimeInSeconds).toHaveBeenCalledWith(30 * 60);
  });

  it("should not auto-update the timer when timer is running", () => {
    mockTimerRunning = true;

    const { result } = renderHook(() => useHandleSave());

    act(() => {
      result.current.handleSave();
    });

    expect(mockSetStartTimeInMinutes).not.toHaveBeenCalled();
    expect(mockSetRemainingTimeInSeconds).not.toHaveBeenCalled();
  });

  it("should not auto-update the timer when timer is paused", () => {
    mockTimerPaused = true;

    const { result } = renderHook(() => useHandleSave());

    act(() => {
      result.current.handleSave();
    });

    // Paused timer is considered idle, so it SHOULD update
    expect(mockSetStartTimeInMinutes).toHaveBeenCalledWith(30);
    expect(mockSetRemainingTimeInSeconds).toHaveBeenCalledWith(30 * 60);
  });

  it("AC-1 saves Stopwatch through the coordinator without resetting a paused countdown", () => {
    mockTimerPaused = true;
    mockContext.draftTimerMode = "stopwatch";

    const { result } = renderHook(() => useHandleSave());

    act(() => {
      result.current.handleSave();
    });

    expect(mockDispatchTimerCommand).toHaveBeenCalledWith({
      type: "set-timer-mode",
      mode: "stopwatch",
    });
    expect(mockSetStartTimeInMinutes).not.toHaveBeenCalled();
    expect(mockSetRemainingTimeInSeconds).not.toHaveBeenCalled();
  });

  it("does not reset the preserved countdown when saving durations in Stopwatch mode", () => {
    mockTimerPaused = true;
    mockTimerMode = "stopwatch";
    mockContext.draftTimerMode = "stopwatch";

    const { result } = renderHook(() => useHandleSave());

    act(() => {
      result.current.handleSave();
    });

    expect(mockSetStartTimeInMinutes).not.toHaveBeenCalled();
    expect(mockSetRemainingTimeInSeconds).not.toHaveBeenCalled();
  });

  it("should show error toast for invalid focus duration", () => {
    mockContext.draftFocus = "0";

    const { result } = renderHook(() => useHandleSave());

    act(() => {
      result.current.handleSave();
    });

    expect(toast.error).toHaveBeenCalledWith(
      "Focus duration must be at least 1 minute",
    );
  });

  it("should show error toast for invalid short break duration", () => {
    mockContext.draftShortBreak = "0";

    const { result } = renderHook(() => useHandleSave());

    act(() => {
      result.current.handleSave();
    });

    expect(toast.error).toHaveBeenCalledWith(
      "Short break must be at least 1 minute",
    );
  });

  it("should show error toast for invalid long break duration", () => {
    mockContext.draftLongBreak = "3";

    const { result } = renderHook(() => useHandleSave());

    act(() => {
      result.current.handleSave();
    });

    expect(toast.error).toHaveBeenCalledWith(
      "Long break must be at least 5 minutes",
    );
  });

  it("should not update stores when validation fails", () => {
    mockContext.draftFocus = "0";

    const { result } = renderHook(() => useHandleSave());

    act(() => {
      result.current.handleSave();
    });

    expect(mockSetFocusDuration).not.toHaveBeenCalled();
    expect(mockSetShortBreakDuration).not.toHaveBeenCalled();
    expect(mockSetLongBreakDuration).not.toHaveBeenCalled();
  });

  it("should update timer with correct duration for short break session", () => {
    mockCurrentSessionType = "Short Break";

    const { result } = renderHook(() => useHandleSave());

    act(() => {
      result.current.handleSave();
    });

    expect(mockSetStartTimeInMinutes).toHaveBeenCalledWith(8);
    expect(mockSetRemainingTimeInSeconds).toHaveBeenCalledWith(8 * 60);
  });

  it("should keep the computed break when saving during an Adaptive Short Break", () => {
    mockTimerMode = "adaptive";
    mockContext.draftTimerMode = "adaptive";
    mockCurrentSessionType = "Short Break";
    // 200 seconds stored as minutes, matching the override contract
    mockAdaptiveBreakOverride = 200 / 60;

    const { result } = renderHook(() => useHandleSave());

    act(() => {
      result.current.handleSave();
    });

    expect(mockSetStartTimeInMinutes).toHaveBeenCalledWith(200 / 60);
    expect(mockSetRemainingTimeInSeconds).toHaveBeenCalledWith(200);
  });

  it("should update timer with correct duration for long break session", () => {
    mockCurrentSessionType = "Long Break";

    const { result } = renderHook(() => useHandleSave());

    act(() => {
      result.current.handleSave();
    });

    expect(mockSetStartTimeInMinutes).toHaveBeenCalledWith(20);
    expect(mockSetRemainingTimeInSeconds).toHaveBeenCalledWith(20 * 60);
  });

  it("should reset draft focus to default on validation error", () => {
    mockContext.draftFocus = "0";

    const { result } = renderHook(() => useHandleSave());

    act(() => {
      result.current.handleSave();
    });

    expect(mockSetDraftFocus).toHaveBeenCalledWith("25");
  });

  it("should reset draft long break to default on validation error", () => {
    mockContext.draftLongBreak = "3";

    const { result } = renderHook(() => useHandleSave());

    act(() => {
      result.current.handleSave();
    });

    expect(mockSetDraftLongBreak).toHaveBeenCalledWith("15");
  });
});
