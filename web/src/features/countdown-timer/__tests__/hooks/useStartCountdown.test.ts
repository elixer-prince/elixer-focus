import { act, renderHook } from "@testing-library/react";

function createMockAudio() {
  return {
    currentTime: 0,
    play: vi.fn().mockResolvedValue(undefined),
    pause: vi.fn(),
  };
}

const mocks = vi.hoisted(() => ({
  startEndTicking: vi.fn(),
  stopEndTicking: vi.fn(),
  runInterval: vi.fn(),
  calculateNewRemainingSeconds: vi.fn(),
  timerEndedWhileAway: vi.fn(),
  timerShouldBeTickingOnRefresh: vi.fn(),
  timerShouldNotBeActiveOnRefresh: vi.fn(),
  handleEndedTimerWhileAway: vi.fn(),
  setTimerRunning: vi.fn(),
  setTimerPaused: vi.fn(),
  setRemainingTimeInSeconds: vi.fn(),
  playSound: vi.fn(),
  saveToLocalStorage: vi.fn(),
  clearIntervalIfItExists: vi.fn(),
  calculateEndTime: vi.fn(),
  requestNotificationPermission: vi.fn(),
  dispatchTimerCommand: vi.fn(),
  getFromLocalStorage: vi.fn(),
  timerPausedValue: true,
  activeTimerSnapshot: null as { status: string } | null,
  remainingTimeInSecondsValue: 1500,
  timerOnClickSoundEffectRef: { current: "timer-on-sound" as string | null },
  timerBeepSoundEffectRef: { current: createMockAudio() },
  hasPlayedEndBeepRef: { current: false },
  timerEndTimeRef: { current: null as number | null },
  timerIntervalRef: { current: 123 as number | null },
}));

vi.mock("@/features/countdown-timer/hooks/useEndTicking", () => ({
  default: () => ({
    startEndTicking: mocks.startEndTicking,
    stopEndTicking: mocks.stopEndTicking,
  }),
}));

vi.mock("@/features/countdown-timer/hooks/useCountdownInterval", () => ({
  default: () => ({
    runInterval: mocks.runInterval,
  }),
}));

vi.mock("@/features/countdown-timer/hooks/useCountdownHelpers", () => ({
  default: () => ({
    calculateNewRemainingSeconds: mocks.calculateNewRemainingSeconds,
    timerEndedWhileAway: mocks.timerEndedWhileAway,
    timerShouldBeTickingOnRefresh: mocks.timerShouldBeTickingOnRefresh,
    timerShouldNotBeActiveOnRefresh: mocks.timerShouldNotBeActiveOnRefresh,
    handleEndedTimerWhileAway: mocks.handleEndedTimerWhileAway,
  }),
}));

vi.mock("@/features/countdown-timer/hooks/useCountdownContext", () => ({
  default: () => ({
    timerOnClickSoundEffectRef: mocks.timerOnClickSoundEffectRef,
    timerBeepSoundEffectRef: mocks.timerBeepSoundEffectRef,
    hasPlayedEndBeepRef: mocks.hasPlayedEndBeepRef,
    timerEndTimeRef: mocks.timerEndTimeRef,
    timerIntervalRef: mocks.timerIntervalRef,
  }),
}));

vi.mock("@/features/countdown-timer/stores/countdown-store", () => ({
  useActiveTimerSnapshot: () => mocks.activeTimerSnapshot,
  useTimerPaused: () => mocks.timerPausedValue,
  useRemainingTimeInSeconds: () => mocks.remainingTimeInSecondsValue,
  useSetTimerRunning: () => mocks.setTimerRunning,
  useSetTimerPaused: () => mocks.setTimerPaused,
  useSetRemainingTimeInSeconds: () => mocks.setRemainingTimeInSeconds,
}));

vi.mock("@/features/countdown-timer/stores/session-history-store", () => ({
  useLastCompletedSession: () => null,
}));

vi.mock("@/features/countdown-timer/services/timer-coordinator", () => ({
  dispatchTimerCommand: mocks.dispatchTimerCommand,
}));

vi.mock("@/features/countdown-timer/utils/calculations", () => ({
  calculateEndTime: mocks.calculateEndTime,
}));

vi.mock("@/utils/interval", () => ({
  clearIntervalIfItExists: mocks.clearIntervalIfItExists,
}));

vi.mock("@/utils/sound", () => ({
  playSound: mocks.playSound,
}));

vi.mock("@/utils/storage", () => ({
  getFromLocalStorage: mocks.getFromLocalStorage,
  saveToLocalStorage: mocks.saveToLocalStorage,
}));

vi.mock("@/features/countdown-timer/hooks/useNotification", () => ({
  default: () => ({
    requestNotificationPermission: mocks.requestNotificationPermission,
  }),
}));

import useStartCountdown from "@/features/countdown-timer/hooks/useStartCountdown";

describe("useStartCountdown", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.timerPausedValue = true;
    mocks.activeTimerSnapshot = null;
    mocks.remainingTimeInSecondsValue = 1500;
    mocks.timerEndTimeRef.current = null;
    mocks.timerIntervalRef.current = 123;
    mocks.getFromLocalStorage.mockReturnValue(null);
    mocks.calculateEndTime.mockReturnValue(999999);
  });

  describe("startCountdown", () => {
    it("should dispatch a start command and request notification permission", () => {
      const { result } = renderHook(() => useStartCountdown());

      act(() => {
        result.current.startCountdown();
      });

      expect(mocks.stopEndTicking).toHaveBeenCalled();
      expect(mocks.dispatchTimerCommand).toHaveBeenCalledWith({
        type: "start",
      });
      expect(mocks.requestNotificationPermission).toHaveBeenCalled();
    });
  });

  describe("startCountdownWithSound", () => {
    it("should do nothing if the timer is not paused", () => {
      mocks.timerPausedValue = false;
      const { result } = renderHook(() => useStartCountdown());

      act(() => {
        result.current.startCountdownWithSound();
      });

      expect(mocks.playSound).not.toHaveBeenCalled();
      expect(mocks.dispatchTimerCommand).not.toHaveBeenCalled();
    });

    it("should play sound and start the countdown when paused", () => {
      const { result } = renderHook(() => useStartCountdown());

      act(() => {
        result.current.startCountdownWithSound();
      });

      expect(mocks.playSound).toHaveBeenCalledWith("timer-on-sound");
      expect(mocks.dispatchTimerCommand).toHaveBeenCalledWith({
        type: "start",
      });
    });
  });

  describe("startCountdownOnPageLoad", () => {
    it("should do nothing when timer should not be active on refresh", () => {
      mocks.timerShouldNotBeActiveOnRefresh.mockReturnValue(true);
      mocks.timerEndTimeRef.current = 1111;

      const { result } = renderHook(() => useStartCountdown());

      act(() => {
        result.current.startCountdownOnPageLoad();
      });

      expect(mocks.clearIntervalIfItExists).not.toHaveBeenCalled();
      expect(mocks.runInterval).not.toHaveBeenCalled();
    });

    it("should do nothing when there is no stored end time", () => {
      mocks.timerShouldNotBeActiveOnRefresh.mockReturnValue(false);
      mocks.timerEndTimeRef.current = null;

      const { result } = renderHook(() => useStartCountdown());

      act(() => {
        result.current.startCountdownOnPageLoad();
      });

      expect(mocks.clearIntervalIfItExists).not.toHaveBeenCalled();
      expect(mocks.runInterval).not.toHaveBeenCalled();
    });

    it("should handle timer ended while away", () => {
      mocks.timerShouldNotBeActiveOnRefresh.mockReturnValue(false);
      mocks.timerEndTimeRef.current = 2222;
      mocks.calculateNewRemainingSeconds.mockReturnValue(-1);
      mocks.timerEndedWhileAway.mockReturnValue(true);

      const { result } = renderHook(() => useStartCountdown());

      act(() => {
        result.current.startCountdownOnPageLoad();
      });

      expect(mocks.clearIntervalIfItExists).toHaveBeenCalledWith(
        mocks.timerIntervalRef,
      );
      expect(mocks.handleEndedTimerWhileAway).toHaveBeenCalled();
      expect(mocks.runInterval).not.toHaveBeenCalled();
    });

    it("keeps an expired account timer running for overrun tracking", () => {
      mocks.timerShouldNotBeActiveOnRefresh.mockReturnValue(false);
      mocks.timerEndTimeRef.current = 2222;
      mocks.calculateNewRemainingSeconds.mockReturnValue(0);
      mocks.timerEndedWhileAway.mockReturnValue(true);
      mocks.activeTimerSnapshot = { status: "running" };

      const { result } = renderHook(() => useStartCountdown());

      act(() => {
        result.current.startCountdownOnPageLoad();
      });

      expect(mocks.handleEndedTimerWhileAway).not.toHaveBeenCalled();
      expect(mocks.setTimerPaused).toHaveBeenCalledWith(false);
      expect(mocks.setTimerRunning).toHaveBeenCalledWith(true);
      expect(mocks.setRemainingTimeInSeconds).toHaveBeenCalledWith(0);
      expect(mocks.saveToLocalStorage).toHaveBeenCalledWith(
        "timerPausedRemainingTime",
        null,
      );
      expect(mocks.runInterval).toHaveBeenCalledWith(2222);
    });

    it("should resume the countdown and optionally start end ticking", () => {
      mocks.timerShouldNotBeActiveOnRefresh.mockReturnValue(false);
      mocks.timerEndTimeRef.current = 3333;
      mocks.calculateNewRemainingSeconds.mockReturnValue(8);
      mocks.timerShouldBeTickingOnRefresh.mockReturnValue(true);
      mocks.timerEndedWhileAway.mockReturnValue(false);

      const { result } = renderHook(() => useStartCountdown());

      act(() => {
        result.current.startCountdownOnPageLoad();
      });

      expect(mocks.clearIntervalIfItExists).toHaveBeenCalledWith(
        mocks.timerIntervalRef,
      );
      expect(mocks.setTimerPaused).toHaveBeenCalledWith(false);
      expect(mocks.setTimerRunning).toHaveBeenCalledWith(true);
      expect(mocks.startEndTicking).toHaveBeenCalled();
      expect(mocks.setRemainingTimeInSeconds).toHaveBeenCalledWith(8);
      expect(mocks.requestNotificationPermission).toHaveBeenCalled();
      expect(mocks.runInterval).toHaveBeenCalledWith(3333);
    });

    it("should restore a paused remaining time without starting the timer", () => {
      mocks.timerShouldNotBeActiveOnRefresh.mockReturnValue(true);
      mocks.timerEndTimeRef.current = null;
      mocks.getFromLocalStorage.mockReturnValue(210);

      const { result } = renderHook(() => useStartCountdown());

      act(() => {
        result.current.startCountdownOnPageLoad();
      });

      expect(mocks.setRemainingTimeInSeconds).toHaveBeenCalledWith(210);
      expect(mocks.runInterval).not.toHaveBeenCalled();
    });
  });
});
