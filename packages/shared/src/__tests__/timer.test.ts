import {
  computeAdaptiveBreak,
  createTimerSettingsSlice,
  isValidAdaptiveBreakRatio,
  type TimerSettingsSlice,
} from "@elixer-focus/shared/timer";
import { createStore } from "zustand/vanilla";
import { describe, expect, it } from "vitest";

describe("shared timer settings", () => {
  it("uses the existing defaults and accepts valid settings", () => {
    const store = createStore<TimerSettingsSlice>()(
      createTimerSettingsSlice<TimerSettingsSlice>(),
    );

    expect(store.getState()).toMatchObject({
      focusDuration: 25,
      shortBreakDuration: 5,
      longBreakDuration: 15,
      sessionCountLimit: 4,
      attributeSessionOverrun: true,
      timerMode: "pomodoro",
      adaptiveBreakRatio: 1 / 3,
    });

    store.getState().setFocusDuration(45);
    store.getState().setSessionCountLimit(8);
    expect(store.getState().focusDuration).toBe(45);
    expect(store.getState().sessionCountLimit).toBe(8);
  });

  it("does not apply invalid duration or session count values", () => {
    const store = createStore<TimerSettingsSlice>()(
      createTimerSettingsSlice<TimerSettingsSlice>(),
    );

    store.getState().setFocusDuration(Number.NaN);
    store.getState().setShortBreakDuration(0);
    store.getState().setSessionCountLimit(1.5);
    store.getState().setSessionCountLimit(9);

    expect(store.getState()).toMatchObject({
      focusDuration: 25,
      shortBreakDuration: 5,
      sessionCountLimit: 4,
    });
  });

  it("switches timer mode and keeps a running session on its mode", () => {
    const store = createStore<TimerSettingsSlice>()(
      createTimerSettingsSlice<TimerSettingsSlice>(),
    );

    store.getState().setTimerMode("adaptive");
    expect(store.getState().timerMode).toBe("adaptive");

    store.getState().setTimerMode("pomodoro");
    expect(store.getState().timerMode).toBe("pomodoro");
  });

  it("validates and ignores invalid adaptive break ratio values", () => {
    const store = createStore<TimerSettingsSlice>()(
      createTimerSettingsSlice<TimerSettingsSlice>(),
    );

    store.getState().setAdaptiveBreakRatio(0.25);
    expect(store.getState().adaptiveBreakRatio).toBe(0.25);

    store.getState().setAdaptiveBreakRatio(0.3333);
    expect(store.getState().adaptiveBreakRatio).toBe(0.3333);

    // Below one quarter is ignored
    store.getState().setAdaptiveBreakRatio(0.24);
    expect(store.getState().adaptiveBreakRatio).toBe(0.3333);

    // Above one third is ignored
    store.getState().setAdaptiveBreakRatio(0.34);
    expect(store.getState().adaptiveBreakRatio).toBe(0.3333);
  });

  it("accepts only ratios from one quarter to one third", () => {
    expect(isValidAdaptiveBreakRatio(0.25)).toBe(true);
    expect(isValidAdaptiveBreakRatio(1 / 3)).toBe(true);
    expect(isValidAdaptiveBreakRatio(0.3)).toBe(true);
    expect(isValidAdaptiveBreakRatio(0.24)).toBe(false);
    expect(isValidAdaptiveBreakRatio(0.34)).toBe(false);
    expect(isValidAdaptiveBreakRatio(NaN)).toBe(false);
  });

  it("computes the adaptive break as the longer of one minute or the proportional break", () => {
    expect(computeAdaptiveBreak(1_500, 1 / 3)).toBe(500);
    expect(computeAdaptiveBreak(600, 0.25)).toBe(150);
    expect(computeAdaptiveBreak(30, 1 / 3)).toBe(60);
    expect(computeAdaptiveBreak(0, 1 / 3)).toBe(60);
  });
});
