import { act, renderHook } from "@testing-library/react";

const mocks = vi.hoisted(() => ({
  resetPageTitle: vi.fn(),
  confirm: vi.fn(),
  useTimerRunning: vi.fn(() => false),
  useCurrentSessionType: vi.fn(() => "Focus"),
  dispatchTimerCommand: vi.fn(),
}));

vi.mock("@/hooks/usePageTitle", () => ({
  default: () => ({
    resetPageTitle: mocks.resetPageTitle,
  }),
}));

vi.mock("@/features/countdown-timer/stores/countdown-store", () => ({
  useTimerRunning: mocks.useTimerRunning,
}));

vi.mock("@/features/countdown-timer/stores/session-history-store", () => ({
  useLastCompletedSession: () => null,
}));

vi.mock("@/features/countdown-timer/services/timer-coordinator", () => ({
  dispatchTimerCommand: mocks.dispatchTimerCommand,
}));

vi.mock("@/components/confirm/useConfirm", () => ({
  default: () => mocks.confirm,
}));

vi.mock("@/features/countdown-timer/stores/session-store", () => ({
  useCurrentSessionType: mocks.useCurrentSessionType,
}));

import useSessionSwitch from "@/features/countdown-timer/hooks/useSessionSwitch";

describe("useSessionSwitch", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.useTimerRunning.mockReturnValue(false);
    mocks.useCurrentSessionType.mockReturnValue("Focus");
    mocks.confirm.mockResolvedValue(true);
  });

  describe("switchToFocus", () => {
    it("should do nothing if already on Focus session", () => {
      mocks.useCurrentSessionType.mockReturnValue("Focus");

      const { result } = renderHook(() => useSessionSwitch());

      act(() => {
        result.current.switchToFocus();
      });

      expect(mocks.confirm).not.toHaveBeenCalled();
    });

    it("should switch immediately when timer is not running", () => {
      mocks.useTimerRunning.mockReturnValue(false);
      mocks.useCurrentSessionType.mockReturnValue("Short Break");

      const { result } = renderHook(() => useSessionSwitch());

      act(() => {
        result.current.switchToFocus();
      });

      expect(mocks.dispatchTimerCommand).toHaveBeenCalledWith({
        type: "switch-session",
        sessionType: "Focus",
      });
      expect(mocks.confirm).not.toHaveBeenCalled();
    });

    it("should show confirmation dialog when timer is running", async () => {
      mocks.useTimerRunning.mockReturnValue(true);
      mocks.useCurrentSessionType.mockReturnValue("Short Break");

      const { result } = renderHook(() => useSessionSwitch());

      await act(async () => {
        await result.current.switchToFocus();
      });

      expect(mocks.confirm).toHaveBeenCalledWith({
        message:
          "Switching sessions will reset the current timer. Do you want to proceed?",
        confirmLabel: "Switch",
      });
    });

    it("should switch when confirmed while timer is running", async () => {
      mocks.useTimerRunning.mockReturnValue(true);
      mocks.useCurrentSessionType.mockReturnValue("Short Break");

      const { result } = renderHook(() => useSessionSwitch());

      await act(async () => {
        await result.current.switchToFocus();
      });

      expect(mocks.dispatchTimerCommand).toHaveBeenCalledWith({
        type: "switch-session",
        sessionType: "Focus",
      });
      expect(mocks.resetPageTitle).toHaveBeenCalled();
    });

    it("should not switch when confirmation is denied", async () => {
      mocks.useTimerRunning.mockReturnValue(true);
      mocks.useCurrentSessionType.mockReturnValue("Short Break");
      mocks.confirm.mockResolvedValue(false);

      const { result } = renderHook(() => useSessionSwitch());

      await act(async () => {
        await result.current.switchToFocus();
      });

      expect(mocks.dispatchTimerCommand).not.toHaveBeenCalled();
    });
  });

  describe("switchToShortBreak", () => {
    it("should do nothing if already on Short Break session", () => {
      mocks.useCurrentSessionType.mockReturnValue("Short Break");

      const { result } = renderHook(() => useSessionSwitch());

      act(() => {
        result.current.switchToShortBreak();
      });

      expect(mocks.confirm).not.toHaveBeenCalled();
    });

    it("should switch immediately when timer is not running", () => {
      mocks.useTimerRunning.mockReturnValue(false);
      mocks.useCurrentSessionType.mockReturnValue("Focus");

      const { result } = renderHook(() => useSessionSwitch());

      act(() => {
        result.current.switchToShortBreak();
      });

      expect(mocks.dispatchTimerCommand).toHaveBeenCalledWith({
        type: "switch-session",
        sessionType: "Short Break",
      });
    });
  });

  describe("switchToLongBreak", () => {
    it("should do nothing if already on Long Break session", () => {
      mocks.useCurrentSessionType.mockReturnValue("Long Break");

      const { result } = renderHook(() => useSessionSwitch());

      act(() => {
        result.current.switchToLongBreak();
      });

      expect(mocks.confirm).not.toHaveBeenCalled();
    });

    it("should switch immediately when timer is not running", () => {
      mocks.useTimerRunning.mockReturnValue(false);
      mocks.useCurrentSessionType.mockReturnValue("Focus");

      const { result } = renderHook(() => useSessionSwitch());

      act(() => {
        result.current.switchToLongBreak();
      });

      expect(mocks.dispatchTimerCommand).toHaveBeenCalledWith({
        type: "switch-session",
        sessionType: "Long Break",
      });
    });
  });
});
