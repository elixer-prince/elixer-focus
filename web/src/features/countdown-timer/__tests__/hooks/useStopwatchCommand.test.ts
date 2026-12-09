import { act, renderHook } from "@testing-library/react";

const mocks = vi.hoisted(() => ({
  playSoundMock: vi.fn(),
  dispatchTimerCommandMock: vi.fn(),
  timerOnClickSoundEffectRef: { current: "on-sound" as string | null },
  timerOffClickSoundEffectRef: { current: "off-sound" as string | null },
  resetTimerSoundEffectRef: { current: "reset-sound" as string | null },
}));

vi.mock("@/features/countdown-timer/hooks/useCountdownContext", () => ({
  default: () => ({
    timerOnClickSoundEffectRef: mocks.timerOnClickSoundEffectRef,
    timerOffClickSoundEffectRef: mocks.timerOffClickSoundEffectRef,
    resetTimerSoundEffectRef: mocks.resetTimerSoundEffectRef,
  }),
}));

vi.mock("@/features/countdown-timer/services/timer-coordinator", () => ({
  dispatchTimerCommand: mocks.dispatchTimerCommandMock,
}));

vi.mock("@/utils/sound", () => ({
  playSound: mocks.playSoundMock,
}));

import useStopwatchCommand from "@/features/countdown-timer/hooks/useStopwatchCommand";

describe("useStopwatchCommand", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it.each([
    ["stopwatch-start", "on-sound"],
    ["stopwatch-resume", "on-sound"],
    ["stopwatch-pause", "off-sound"],
    ["stopwatch-stop", "reset-sound"],
    ["stopwatch-reset", "reset-sound"],
  ] as const)("plays %s with the %s effect", (type, sound) => {
    const { result } = renderHook(() => useStopwatchCommand());

    act(() => {
      result.current({ type });
    });

    expect(mocks.playSoundMock).toHaveBeenCalledWith(sound);
    expect(mocks.dispatchTimerCommandMock).toHaveBeenCalledWith({ type });
  });
});
