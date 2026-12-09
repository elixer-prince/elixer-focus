import { renderHook } from "@testing-library/react";
import { vi } from "vitest";

let mockDraftSessionCountLimit = "4";
let mockDraftAdaptiveBreakRatio = "0.3333333333333333";
let mockDraftIdleReminderDelay = "15";
let mockDraftTimerMode = "pomodoro";

vi.mock("@/features/settings/timer/hooks/useTimerSettingsContext", () => ({
  useTimerSettingsContext: () => ({
    draftFocus: "25",
    draftSessionCountLimit: mockDraftSessionCountLimit,
    draftShortBreak: "5",
    draftLongBreak: "15",
    draftTimerMode: mockDraftTimerMode,
    draftAdaptiveBreakRatio: mockDraftAdaptiveBreakRatio,
    draftIdleReminderDelay: mockDraftIdleReminderDelay,
    setDraftFocus: vi.fn(),
    setDraftSessionCountLimit: vi.fn(),
    setDraftShortBreak: vi.fn(),
    setDraftLongBreak: vi.fn(),
    setDraftTimerMode: vi.fn(),
    setDraftAdaptiveBreakRatio: vi.fn(),
    setDraftIdleReminderDelay: vi.fn(),
  }),
}));

vi.mock("@/features/countdown-timer/stores/session-store", () => ({
  useFocusDuration: () => 25,
  useShortBreakDuration: () => 5,
  useLongBreakDuration: () => 15,
  useSessionCountLimit: () => 4,
  useTimerMode: () => "pomodoro",
  useAdaptiveBreakRatio: () => 1 / 3,
  useIdleReminderDelay: () => 15,
  isValidIdleReminderDelay: (value: number) =>
    Number.isInteger(value) && value >= 5 && value <= 60 && value % 5 === 0,
}));

import useValidation from "@/features/settings/timer/hooks/useValidation";

describe("useValidation", () => {
  beforeEach(() => {
    mockDraftSessionCountLimit = "4";
    mockDraftAdaptiveBreakRatio = "0.3333333333333333";
    mockDraftIdleReminderDelay = "15";
    mockDraftTimerMode = "pomodoro";
  });

  it("should report no unsaved changes when drafts match store values", () => {
    const { result } = renderHook(() => useValidation());

    expect(result.current.hasUnsavedChanges).toBe(false);
  });

  it("should include the timer mode draft in unsaved changes", () => {
    mockDraftTimerMode = "adaptive";

    const { result } = renderHook(() => useValidation());

    expect(result.current.hasUnsavedChanges).toBe(true);
  });

  it("should accept only adaptive break ratios from one quarter to one third", () => {
    const { result } = renderHook(() => useValidation());

    expect(result.current.validateAdaptiveBreakRatio("0.25")).toBe(0.25);
    expect(result.current.validateAdaptiveBreakRatio("0.3")).toBe(0.3);
    expect(result.current.validateAdaptiveBreakRatio("0.3333")).toBe(0.3333);
    expect(result.current.validateAdaptiveBreakRatio("")).toBeNull();
    expect(result.current.validateAdaptiveBreakRatio("0.24")).toBeNull();
    expect(result.current.validateAdaptiveBreakRatio("0.34")).toBeNull();
    expect(result.current.validateAdaptiveBreakRatio("abc")).toBeNull();
  });

  it("should mark invalid adaptive break ratio drafts", () => {
    mockDraftAdaptiveBreakRatio = "0.34";

    const { result } = renderHook(() => useValidation());

    expect(result.current.isAdaptiveBreakRatioInvalid).toBe(true);
  });

  it("should accept only whole session counts from 1 through 8", () => {
    const { result } = renderHook(() => useValidation());

    expect(result.current.validateSessionCountLimit("1")).toBe(1);
    expect(result.current.validateSessionCountLimit("8")).toBe(8);
    expect(result.current.validateSessionCountLimit("")).toBeNull();
    expect(result.current.validateSessionCountLimit("0")).toBeNull();
    expect(result.current.validateSessionCountLimit("9")).toBeNull();
    expect(result.current.validateSessionCountLimit("1.5")).toBeNull();
  });

  it("accepts reminder delays from 5 to 60 in 5 minute steps", () => {
    const { result } = renderHook(() => useValidation());

    expect(result.current.validateIdleReminderDelay("5")).toBe(5);
    expect(result.current.validateIdleReminderDelay("15")).toBe(15);
    expect(result.current.validateIdleReminderDelay("60")).toBe(60);
    expect(result.current.validateIdleReminderDelay("4")).toBeNull();
    expect(result.current.validateIdleReminderDelay("65")).toBeNull();
    expect(result.current.validateIdleReminderDelay("12")).toBeNull();
    expect(result.current.validateIdleReminderDelay("")).toBeNull();
  });

  it("marks an invalid reminder delay draft", () => {
    mockDraftIdleReminderDelay = "12";

    const { result } = renderHook(() => useValidation());

    expect(result.current.isIdleReminderDelayInvalid).toBe(true);
    expect(result.current.hasUnsavedChanges).toBe(true);
  });

  it("should mark invalid session count drafts", () => {
    mockDraftSessionCountLimit = "1.5";

    const { result } = renderHook(() => useValidation());

    expect(result.current.isSessionCountLimitInvalid).toBe(true);
  });

  it("should validate a valid number and return it", () => {
    const { result } = renderHook(() => useValidation());
    const setDraft = vi.fn();

    const returned = result.current.validateAndSet("30", setDraft, 1);

    expect(returned).toBe(30);
    expect(setDraft).toHaveBeenCalledWith("30");
  });

  it("should handle empty input", () => {
    const { result } = renderHook(() => useValidation());
    const setDraft = vi.fn();

    const returned = result.current.validateAndSet("", setDraft, 1);

    expect(returned).toBeNull();
    expect(setDraft).toHaveBeenCalledWith("");
  });

  it("should revert invalid input to minimum value", () => {
    const { result } = renderHook(() => useValidation());
    const setDraft = vi.fn();

    const returned = result.current.validateAndSet("abc", setDraft, 1);

    expect(returned).toBe(1);
    expect(setDraft).toHaveBeenCalledWith("1");
  });

  it("should allow typing below minimum but not return a valid value", () => {
    const { result } = renderHook(() => useValidation());
    const setDraft = vi.fn();

    const returned = result.current.validateAndSet("0", setDraft, 1);

    expect(returned).toBeNull();
    expect(setDraft).toHaveBeenCalledWith("0");
  });
});
