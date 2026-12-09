import { describe, it, expect } from "vitest";

import {
  computeAdaptiveBreak,
  createTimerSettingsSlice,
  defaultTimerSettings,
  isValidAdaptiveBreakRatio,
  isValidSessionCountLimit,
  isValidTimerDuration,
  type TimerSettingsSlice,
} from "../timer";

describe("isValidTimerDuration", () => {
  it("accepts a positive finite duration", () => {
    expect(isValidTimerDuration(25)).toBe(true);
    expect(isValidTimerDuration(1)).toBe(true);
    expect(isValidTimerDuration(1.5)).toBe(true);
  });

  it("rejects zero, negative, and non finite durations", () => {
    expect(isValidTimerDuration(0)).toBe(false);
    expect(isValidTimerDuration(-1)).toBe(false);
    expect(isValidTimerDuration(NaN)).toBe(false);
    expect(isValidTimerDuration(Infinity)).toBe(false);
  });
});

describe("isValidSessionCountLimit", () => {
  it("accepts integers from 1 to 8", () => {
    expect(isValidSessionCountLimit(1)).toBe(true);
    expect(isValidSessionCountLimit(4)).toBe(true);
    expect(isValidSessionCountLimit(8)).toBe(true);
  });

  it("rejects out of range and non integer limits", () => {
    expect(isValidSessionCountLimit(0)).toBe(false);
    expect(isValidSessionCountLimit(9)).toBe(false);
    expect(isValidSessionCountLimit(2.5)).toBe(false);
    expect(isValidSessionCountLimit(-1)).toBe(false);
  });
});

describe("isValidAdaptiveBreakRatio", () => {
  it("accepts ratios from 0.25 to one third", () => {
    expect(isValidAdaptiveBreakRatio(0.25)).toBe(true);
    expect(isValidAdaptiveBreakRatio(1 / 3)).toBe(true);
    expect(isValidAdaptiveBreakRatio(0.3)).toBe(true);
  });

  it("rejects ratios outside the range", () => {
    expect(isValidAdaptiveBreakRatio(0.2)).toBe(false);
    expect(isValidAdaptiveBreakRatio(0.34)).toBe(false);
    expect(isValidAdaptiveBreakRatio(0)).toBe(false);
    expect(isValidAdaptiveBreakRatio(NaN)).toBe(false);
  });
});

describe("computeAdaptiveBreak", () => {
  it("computes the proportional break from focus seconds", () => {
    expect(computeAdaptiveBreak(1500, 1 / 3)).toBe(500);
    expect(computeAdaptiveBreak(600, 0.25)).toBe(150);
  });

  it("never returns below one minute", () => {
    expect(computeAdaptiveBreak(30, 0.25)).toBe(60);
    expect(computeAdaptiveBreak(10, 1 / 3)).toBe(60);
  });
});

describe("defaultTimerSettings", () => {
  it("carries the documented defaults", () => {
    expect(defaultTimerSettings.focusDuration).toBe(25);
    expect(defaultTimerSettings.shortBreakDuration).toBe(5);
    expect(defaultTimerSettings.longBreakDuration).toBe(15);
    expect(defaultTimerSettings.sessionCountLimit).toBe(4);
    expect(defaultTimerSettings.timerMode).toBe("pomodoro");
    expect(defaultTimerSettings.adaptiveBreakRatio).toBe(1 / 3);
  });
});

describe("createTimerSettingsSlice", () => {
  const build = () => {
    const state = {
      ...defaultTimerSettings,
      createdAt: 1000,
      updatedAt: 1000,
    } as TimerSettingsSlice;
    const set = (patch: Partial<TimerSettingsSlice>) => {
      Object.assign(state, patch);
    };
    const create =
      createTimerSettingsSlice<TimerSettingsSlice>() as unknown as (
        set: (patch: Partial<TimerSettingsSlice>) => void,
      ) => TimerSettingsSlice;
    const slice = create(set);

    return { slice, state };
  };

  it("initialises defaults with timestamps", () => {
    const { slice } = build();
    expect(slice.focusDuration).toBe(25);
    expect(slice.timerMode).toBe("pomodoro");
    expect(typeof slice.createdAt).toBe("number");
    expect(typeof slice.updatedAt).toBe("number");
  });

  it("updates focus duration and stamps updatedAt", () => {
    const { slice, state } = build();
    const before = state.updatedAt;
    slice.setFocusDuration(30);
    expect(state.focusDuration).toBe(30);
    expect(state.updatedAt).toBeGreaterThanOrEqual(before);
  });

  it("ignores an invalid duration", () => {
    const { slice, state } = build();
    slice.setFocusDuration(0);
    expect(state.focusDuration).toBe(25);
  });

  it("updates session count limit within range", () => {
    const { slice, state } = build();
    slice.setSessionCountLimit(6);
    expect(state.sessionCountLimit).toBe(6);
  });

  it("rejects a session count limit outside 1 to 8", () => {
    const { slice, state } = build();
    slice.setSessionCountLimit(9);
    expect(state.sessionCountLimit).toBe(4);
  });

  it("switches timer mode", () => {
    const { slice, state } = build();
    slice.setTimerMode("adaptive");
    expect(state.timerMode).toBe("adaptive");
    slice.setTimerMode("stopwatch");
    expect(state.timerMode).toBe("stopwatch");
  });

  it("updates adaptive break ratio inside the allowed range", () => {
    const { slice, state } = build();
    slice.setAdaptiveBreakRatio(0.3);
    expect(state.adaptiveBreakRatio).toBe(0.3);
  });

  it("rejects an adaptive break ratio outside the allowed range", () => {
    const { slice, state } = build();
    slice.setAdaptiveBreakRatio(0.2);
    expect(state.adaptiveBreakRatio).toBe(1 / 3);
  });
});
