import { act, renderHook } from "@testing-library/react";

const mocks = vi.hoisted(() => ({
  timerIntervalRef: { current: null as ReturnType<typeof setInterval> | null },
  sessionProgressIntervalRef: {
    current: null as ReturnType<typeof setInterval> | null,
  },
  timerEndTimeRef: { current: null as number | null },
  resetTimerSoundEffectRef: { current: null as HTMLAudioElement | null },
  hasPlayedEndBeepRef: { current: false },
  resetTimerStorage: vi.fn(),
  resetPageTitle: vi.fn(),
  clearIntervalIfItExists: vi.fn(),
  playSound: vi.fn(),
  confirm: vi.fn(),
  dispatchTimerCommand: vi.fn(),
  convertMinutesToSeconds: vi.fn((minutes: number) => minutes * 60),
  useCurrentSessionType: vi.fn(() => "Focus"),
  useFocusDuration: vi.fn(() => 25),
  useShortBreakDuration: vi.fn(() => 5),
  useLongBreakDuration: vi.fn(() => 15),
  useTimerRunning: vi.fn(() => false),
}));

vi.mock("@/features/countdown-timer/hooks/useCountdownContext", () => ({
  default: () => ({
    timerIntervalRef: mocks.timerIntervalRef,
    sessionProgressIntervalRef: mocks.sessionProgressIntervalRef,
    timerEndTimeRef: mocks.timerEndTimeRef,
    resetTimerSoundEffectRef: mocks.resetTimerSoundEffectRef,
    hasPlayedEndBeepRef: mocks.hasPlayedEndBeepRef,
  }),
}));

vi.mock("@/hooks/usePageTitle", () => ({
  default: () => ({
    resetPageTitle: mocks.resetPageTitle,
  }),
}));

vi.mock("@/features/countdown-timer/hooks/useCountdownStorage", () => ({
  default: () => ({
    resetTimerStorage: mocks.resetTimerStorage,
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

vi.mock("@/features/countdown-timer/stores/session-store", () => ({
  useFocusDuration: mocks.useFocusDuration,
  useShortBreakDuration: mocks.useShortBreakDuration,
  useLongBreakDuration: mocks.useLongBreakDuration,
  useCurrentSessionType: mocks.useCurrentSessionType,
}));

vi.mock("@/utils/interval", () => ({
  clearIntervalIfItExists: mocks.clearIntervalIfItExists,
}));

vi.mock("@/utils/sound", () => ({
  playSound: mocks.playSound,
}));

vi.mock("@/utils/conversion", () => ({
  convertMinutesToSeconds: mocks.convertMinutesToSeconds,
}));

vi.mock("@/components/confirm/useConfirm", () => ({
  default: () => mocks.confirm,
}));

import useResetCountdown from "@/features/countdown-timer/hooks/useResetCountdown";

describe("useResetCountdown", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.timerIntervalRef.current = null;
    mocks.confirm.mockResolvedValue(true);
    mocks.useCurrentSessionType.mockReturnValue("Focus");
    mocks.useTimerRunning.mockReturnValue(false);
  });

  describe("resetCountdown", () => {
    it("should clear the timer interval", () => {
      mocks.timerIntervalRef.current = setInterval(() => {}, 1000);

      const { result } = renderHook(() => useResetCountdown());

      act(() => {
        result.current.resetCountdown();
      });

      expect(mocks.clearIntervalIfItExists).toHaveBeenCalledWith(
        mocks.timerIntervalRef,
      );
    });

    it("should dispatch a reset command", () => {
      const { result } = renderHook(() => useResetCountdown());

      act(() => {
        result.current.resetCountdown();
      });

      expect(mocks.dispatchTimerCommand).toHaveBeenCalledWith({
        type: "reset",
      });
    });

    it("should reset the page title", () => {
      const { result } = renderHook(() => useResetCountdown());

      act(() => {
        result.current.resetCountdown();
      });

      expect(mocks.resetPageTitle).toHaveBeenCalled();
    });
  });

  describe("resetCountdownWithSound", () => {
    it("should do nothing if timer is not running", () => {
      mocks.useTimerRunning.mockReturnValue(false);

      const { result } = renderHook(() => useResetCountdown());

      act(() => {
        result.current.resetCountdownWithSound();
      });

      expect(mocks.confirm).not.toHaveBeenCalled();
    });

    it("should show confirmation dialog when timer is running", async () => {
      mocks.useTimerRunning.mockReturnValue(true);

      const { result } = renderHook(() => useResetCountdown());

      await act(async () => {
        await result.current.resetCountdownWithSound();
      });

      expect(mocks.confirm).toHaveBeenCalledWith({
        message: "Are you sure you want to reset the countdown?",
        confirmLabel: "Reset",
      });
    });

    it("should reset countdown and play sound when confirmed", async () => {
      mocks.useTimerRunning.mockReturnValue(true);
      mocks.resetTimerSoundEffectRef.current = {} as HTMLAudioElement;

      const { result } = renderHook(() => useResetCountdown());

      await act(async () => {
        await result.current.resetCountdownWithSound();
      });

      expect(mocks.dispatchTimerCommand).toHaveBeenCalledWith({
        type: "reset",
      });
      expect(mocks.resetPageTitle).toHaveBeenCalled();
      expect(mocks.playSound).toHaveBeenCalledWith(
        mocks.resetTimerSoundEffectRef.current,
      );
    });

    it("should not reset countdown when confirmation is denied", async () => {
      mocks.useTimerRunning.mockReturnValue(true);
      mocks.confirm.mockResolvedValue(false);

      const { result } = renderHook(() => useResetCountdown());

      await act(async () => {
        await result.current.resetCountdownWithSound();
      });

      expect(mocks.resetTimerStorage).not.toHaveBeenCalled();
      expect(mocks.playSound).not.toHaveBeenCalled();
    });
  });
});
