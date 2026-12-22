import { renderHook } from "@testing-library/react";
import { beforeEach, describe, expect, it } from "vitest";

import { useCountdownTimerStore } from "@/features/countdown-timer/stores/countdown-store";
import {
  getRunningTimerProgress,
  useGetTotalFocusTime,
  useGetTotalFocusTimeForRanges,
  useSessionHistoryStore,
} from "@/features/countdown-timer/stores/session-history-store";
import { useSessionStore } from "@/features/countdown-timer/stores/session-store";

describe("useGetTotalFocusTime", () => {
  beforeEach(() => {
    useSessionHistoryStore.setState({
      sessions: [],
      lastCompletedSession: null,
    });
    useCountdownTimerStore.setState({
      timerRunning: true,
      timerPaused: false,
      sessionProgressInSeconds: 150,
    });
    useSessionStore.setState({ currentSessionType: "Focus" });
  });

  it("does not add running progress to a past date range", () => {
    const now = Date.now();
    const dayInMilliseconds = 86400000;
    useSessionHistoryStore.setState({
      sessions: [
        {
          id: "past-focus-session",
          sessionType: "Focus",
          durationInSeconds: 600,
          completedAt: now - dayInMilliseconds - 1000,
        },
      ],
    });

    const { result } = renderHook(() =>
      useGetTotalFocusTime(
        now - 2 * dayInMilliseconds,
        now - dayInMilliseconds,
      ),
    );

    expect(result.current).toBe(600);
  });

  it("adds running progress to the date range that includes now", () => {
    useSessionHistoryStore.setState({ sessions: [] });
    const now = Date.now();

    const { result } = renderHook(() =>
      useGetTotalFocusTime(now - 86400000, now + 86400000),
    );

    expect(result.current).toBe(150);
  });

  it("does not add running progress again while a completed Focus reflection is pending", () => {
    const now = Date.now();
    const completedSession = {
      id: "completed-focus-session",
      sessionType: "Focus" as const,
      durationInSeconds: 1_500,
      completedAt: now - 60 * 60 * 1_000,
    };
    useSessionHistoryStore.setState({
      sessions: [completedSession],
      lastCompletedSession: completedSession,
    });
    useCountdownTimerStore.setState({
      sessionProgressInSeconds: 1_500 + 60 * 60,
    });

    const { result } = renderHook(() =>
      useGetTotalFocusTime(
        now - 24 * 60 * 60 * 1_000,
        now + 24 * 60 * 60 * 1_000,
      ),
    );

    expect(result.current).toBe(1_500);
    expect(getRunningTimerProgress()).toBe(0);

    const { result: rangesResult } = renderHook(() =>
      useGetTotalFocusTimeForRanges([
        {
          start: now - 24 * 60 * 60 * 1_000,
          end: now + 24 * 60 * 60 * 1_000,
        },
      ]),
    );

    expect(rangesResult.current).toEqual([1_500]);
  });
});
