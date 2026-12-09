import { act, renderHook } from "@testing-library/react";

const mocks = vi.hoisted(() => ({
  autoSwitchSessionType: vi.fn(),
  dispatchTimerCommand: vi.fn(),
  playSound: vi.fn(),
  confirm: vi.fn(),
  resetTimerSoundEffectRef: { current: "reset-sound" as string | null },
}));

vi.mock("@/features/countdown-timer/hooks/useSessionSwitch", () => ({
  default: () => ({
    autoSwitchSessionType: mocks.autoSwitchSessionType,
  }),
}));

vi.mock("@/features/countdown-timer/stores/session-history-store", () => ({
  useLastCompletedSession: () => null,
}));

vi.mock("@/features/countdown-timer/services/timer-coordinator", () => ({
  dispatchTimerCommand: mocks.dispatchTimerCommand,
}));

vi.mock("@/features/countdown-timer/hooks/useCountdownContext", () => ({
  default: () => ({
    resetTimerSoundEffectRef: mocks.resetTimerSoundEffectRef,
  }),
}));

vi.mock("@/utils/sound", () => ({
  playSound: mocks.playSound,
}));

vi.mock("@/components/confirm/useConfirm", () => ({
  default: () => mocks.confirm,
}));

import useSkipCountdown from "@/features/countdown-timer/hooks/useSkipCountdown";

describe("useSkipCountdown", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.confirm.mockResolvedValue(true);
  });

  it("should do nothing when confirmation is rejected", async () => {
    mocks.confirm.mockResolvedValue(false);

    const { result } = renderHook(() => useSkipCountdown());

    await act(async () => {
      await result.current.skipCountdown();
    });

    expect(mocks.playSound).not.toHaveBeenCalled();
    expect(mocks.dispatchTimerCommand).not.toHaveBeenCalled();
  });

  it("should play the reset sound and dispatch a skip command on confirm", async () => {
    const { result } = renderHook(() => useSkipCountdown());

    await act(async () => {
      await result.current.skipCountdown();
    });

    expect(mocks.playSound).toHaveBeenCalledWith("reset-sound");
    expect(mocks.dispatchTimerCommand).toHaveBeenCalledWith({ type: "skip" });
  });
});
