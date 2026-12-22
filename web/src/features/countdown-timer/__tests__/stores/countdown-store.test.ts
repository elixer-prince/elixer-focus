import { act, renderHook } from "@testing-library/react";

const loadStore = async () => {
  localStorage.clear();
  vi.resetModules();
  return await import("@/features/countdown-timer/stores/countdown-store");
};

describe("Countdown Timer Store", () => {
  it("should expose the default countdown state", async () => {
    const {
      useTimerRunning,
      useTimerPaused,
      useRemainingTimeInSeconds,
      useStartTimeInMinutes,
      useSessionProgressInSeconds,
      useStopwatchState,
    } = await loadStore();

    expect(renderHook(() => useTimerRunning()).result.current).toBe(false);
    expect(renderHook(() => useTimerPaused()).result.current).toBe(true);
    expect(renderHook(() => useRemainingTimeInSeconds()).result.current).toBe(
      1500,
    );
    expect(renderHook(() => useStartTimeInMinutes()).result.current).toBe(25);
    expect(renderHook(() => useSessionProgressInSeconds()).result.current).toBe(
      0,
    );
    expect(renderHook(() => useStopwatchState()).result.current).toMatchObject({
      status: "idle",
      elapsedMilliseconds: 0,
      segmentStartedAt: null,
    });
  });

  it("should update countdown state values", async () => {
    const {
      useTimerRunning,
      useTimerPaused,
      useRemainingTimeInSeconds,
      useStartTimeInMinutes,
      useSessionProgressInSeconds,
      useSetTimerRunning,
      useSetTimerPaused,
      useSetRemainingTimeInSeconds,
      useSetStartTimeInMinutes,
      useSetSessionProgressInSeconds,
    } = await loadStore();

    const timerRunning = renderHook(() => useTimerRunning()).result;
    const timerPaused = renderHook(() => useTimerPaused()).result;
    const remainingTimeInSeconds = renderHook(() =>
      useRemainingTimeInSeconds(),
    ).result;
    const startTimeInMinutes = renderHook(() => useStartTimeInMinutes()).result;
    const sessionProgressInSeconds = renderHook(() =>
      useSessionProgressInSeconds(),
    ).result;

    const setTimerRunning = renderHook(() => useSetTimerRunning()).result;
    const setTimerPaused = renderHook(() => useSetTimerPaused()).result;
    const setRemainingTimeInSeconds = renderHook(() =>
      useSetRemainingTimeInSeconds(),
    ).result;
    const setStartTimeInMinutes = renderHook(() =>
      useSetStartTimeInMinutes(),
    ).result;
    const setSessionProgressInSeconds = renderHook(() =>
      useSetSessionProgressInSeconds(),
    ).result;

    act(() => {
      setTimerRunning.current(true);
      setTimerPaused.current(false);
      setRemainingTimeInSeconds.current(123);
      setStartTimeInMinutes.current(12);
      setSessionProgressInSeconds.current(45);
    });

    expect(timerRunning.current).toBe(true);
    expect(timerPaused.current).toBe(false);
    expect(remainingTimeInSeconds.current).toBe(123);
    expect(startTimeInMinutes.current).toBe(12);
    expect(sessionProgressInSeconds.current).toBe(45);
  });

  it("should reset session progress", async () => {
    const {
      useSessionProgressInSeconds,
      useSetSessionProgressInSeconds,
      useResetSessionProgressInSeconds,
    } = await loadStore();

    const sessionProgressInSeconds = renderHook(() =>
      useSessionProgressInSeconds(),
    ).result;
    const setSessionProgressInSeconds = renderHook(() =>
      useSetSessionProgressInSeconds(),
    ).result;
    const resetSessionProgressInSeconds = renderHook(() =>
      useResetSessionProgressInSeconds(),
    ).result;

    act(() => {
      setSessionProgressInSeconds.current(99);
    });

    expect(sessionProgressInSeconds.current).toBe(99);

    act(() => {
      resetSessionProgressInSeconds.current();
    });

    expect(sessionProgressInSeconds.current).toBe(0);
  });

  describe("persist configuration", () => {
    it("should declare version 6 in the persist config", async () => {
      const { useSetStartTimeInMinutes } = await loadStore();

      const setStartTimeInMinutes = renderHook(() =>
        useSetStartTimeInMinutes(),
      ).result;

      act(() => {
        setStartTimeInMinutes.current(20);
      });

      const stored = localStorage.getItem("countdown-timer-storage");
      expect(stored).not.toBeNull();
      const parsed = JSON.parse(stored!);
      expect(parsed.version).toBe(6);
    });

    it("should persist recovery state but exclude volatile countdown state", async () => {
      const {
        useCountdownTimerStore,
        useSetStartTimeInMinutes,
        useSetTimerRunning,
        useSetTimerPaused,
        useSetRemainingTimeInSeconds,
        useSetSessionProgressInSeconds,
      } = await loadStore();

      const setStartTimeInMinutes = renderHook(() =>
        useSetStartTimeInMinutes(),
      ).result;
      const setTimerRunning = renderHook(() => useSetTimerRunning()).result;
      const setTimerPaused = renderHook(() => useSetTimerPaused()).result;
      const setRemainingTimeInSeconds = renderHook(() =>
        useSetRemainingTimeInSeconds(),
      ).result;
      const setSessionProgressInSeconds = renderHook(() =>
        useSetSessionProgressInSeconds(),
      ).result;
      const activeTimerSnapshot = {
        status: "running" as const,
        currentSessionType: "Focus" as const,
        currentSessionCount: 2,
        sessionDurationSeconds: 1500,
        sessionProgressSeconds: 8,
        segmentStartedAt: "2026-12-10T12:00:00.000Z",
        endsAt: "2026-12-10T12:24:52.000Z",
        pausedRemainingSeconds: null,
        timerRunId: "countdown-run-1",
        activeRunDurationSeconds: 1500,
        adaptiveBreakOverrideSeconds: null,
        transitionId: "transition-1",
        createdAt: "2026-12-10T12:00:00.000Z",
        updatedAt: "2026-12-10T12:00:08.000Z",
      };

      act(() => {
        setStartTimeInMinutes.current(20);
        setTimerRunning.current(true);
        setTimerPaused.current(false);
        setRemainingTimeInSeconds.current(120);
        setSessionProgressInSeconds.current(8);
        useCountdownTimerStore.setState({ activeTimerSnapshot });
      });

      const stored = localStorage.getItem("countdown-timer-storage");
      expect(stored).not.toBeNull();
      const parsed = JSON.parse(stored!);
      expect(parsed.state).toHaveProperty("startTimeInMinutes", 20);
      expect(parsed.state.activeTimerSnapshot).toEqual(activeTimerSnapshot);
      expect(parsed.state.stopwatchState).toMatchObject({
        status: "idle",
        elapsedMilliseconds: 0,
      });
      expect(parsed.state).not.toHaveProperty("timerRunning");
      expect(parsed.state).not.toHaveProperty("timerPaused");
      expect(parsed.state).not.toHaveProperty("remainingTimeInSeconds");
      expect(parsed.state).not.toHaveProperty("sessionProgressInSeconds");

      vi.resetModules();
      const reloadedStore = await import(
        "@/features/countdown-timer/stores/countdown-store"
      );

      expect(
        renderHook(() => reloadedStore.useActiveTimerSnapshot()).result.current,
      ).toEqual(activeTimerSnapshot);
    });

    it("should persist live Stopwatch state across reloads", async () => {
      const firstStore = await loadStore();
      const setStopwatchState = renderHook(() =>
        firstStore.useSetStopwatchState(),
      ).result;
      const stopwatchState = {
        status: "running" as const,
        elapsedMilliseconds: 12_345,
        segmentStartedAt: "2026-12-08T12:00:00.000Z",
        resumeOnModeReturn: false,
        resumeCountdownOnReturn: true,
      };

      act(() => {
        setStopwatchState.current(stopwatchState);
      });

      vi.resetModules();
      const reloadedStore = await import(
        "@/features/countdown-timer/stores/countdown-store"
      );

      expect(
        renderHook(() => reloadedStore.useStopwatchState()).result.current,
      ).toEqual(stopwatchState);
    });

    it("should migrate legacy countdown state with an idle Stopwatch", async () => {
      localStorage.setItem(
        "countdown-timer-storage",
        JSON.stringify({
          state: { startTimeInMinutes: 20 },
          version: 5,
        }),
      );
      vi.resetModules();

      const store = await import(
        "@/features/countdown-timer/stores/countdown-store"
      );

      expect(
        renderHook(() => store.useStopwatchState()).result.current,
      ).toEqual({
        status: "idle",
        elapsedMilliseconds: 0,
        segmentStartedAt: null,
        resumeOnModeReturn: false,
        resumeCountdownOnReturn: false,
      });
      expect(
        renderHook(() => store.useStartTimeInMinutes()).result.current,
      ).toBe(20);
    });

    it("should persist the adaptive break override across reload", async () => {
      const firstStore = await loadStore();

      const setOverride = renderHook(() =>
        firstStore.useSetAdaptiveBreakOverride(),
      ).result;

      act(() => {
        setOverride.current(200 / 60);
      });

      const stored = localStorage.getItem("countdown-timer-storage");
      expect(stored).not.toBeNull();
      expect(JSON.parse(stored!).state.adaptiveBreakOverride).toBeCloseTo(
        200 / 60,
      );

      vi.resetModules();
      const reloadedStore = await import(
        "@/features/countdown-timer/stores/countdown-store"
      );

      expect(
        renderHook(() => reloadedStore.useAdaptiveBreakOverride()).result
          .current,
      ).toBeCloseTo(200 / 60);
    });

    it("should restore countdown state from localStorage on reload", async () => {
      localStorage.clear();
      vi.resetModules();

      const firstStore = await import(
        "@/features/countdown-timer/stores/countdown-store"
      );

      const setStartTime = renderHook(() =>
        firstStore.useSetStartTimeInMinutes(),
      ).result;

      act(() => {
        setStartTime.current(20);
      });

      const stored = localStorage.getItem("countdown-timer-storage");
      expect(stored).not.toBeNull();

      vi.resetModules();
      const reloadedStore = await import(
        "@/features/countdown-timer/stores/countdown-store"
      );

      expect(
        renderHook(() => reloadedStore.useStartTimeInMinutes()).result.current,
      ).toBe(20);
    });
  });
});
