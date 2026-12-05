import {
  calculateFocusSessionStreak,
  calculateHighestStreak,
} from "@/utils/streak";
import type { CompletedSession } from "@/features/countdown-timer/types/completed-session";

const makeSession = (completedAt: number): CompletedSession => ({
  id: `session-${completedAt}`,
  sessionType: "Focus",
  durationInSeconds: 1500,
  completedAt,
});

const makeBreakSession = (completedAt: number): CompletedSession => ({
  id: `break-${completedAt}`,
  sessionType: "Short Break",
  durationInSeconds: 300,
  completedAt,
});

const dayStart = (date: Date) => {
  const copy = new Date(date);
  copy.setHours(0, 0, 0, 0);
  return copy.getTime();
};

describe("calculateFocusSessionStreak", () => {
  afterEach(() => {
    vi.useRealTimers();
  });

  it("counts consecutive days ending today", () => {
    const today = new Date();
    const yesterday = new Date(today);
    yesterday.setDate(yesterday.getDate() - 1);

    const sessions = [
      makeSession(dayStart(today)),
      makeSession(dayStart(yesterday)),
    ];

    expect(calculateFocusSessionStreak(sessions)).toBe(2);
  });

  it("resets to zero when the most recent session is older than yesterday", () => {
    const today = new Date();
    const twoDaysAgo = new Date(today);
    twoDaysAgo.setDate(twoDaysAgo.getDate() - 2);
    const threeDaysAgo = new Date(today);
    threeDaysAgo.setDate(threeDaysAgo.getDate() - 3);

    const sessions = [
      makeSession(dayStart(twoDaysAgo)),
      makeSession(dayStart(threeDaysAgo)),
    ];

    expect(calculateFocusSessionStreak(sessions)).toBe(0);
  });

  it("keeps the streak alive when yesterday has a session but today does not yet", () => {
    const today = new Date();
    const yesterday = new Date(today);
    yesterday.setDate(yesterday.getDate() - 1);
    const twoDaysAgo = new Date(today);
    twoDaysAgo.setDate(twoDaysAgo.getDate() - 2);

    const sessions = [
      makeSession(dayStart(yesterday)),
      makeSession(dayStart(twoDaysAgo)),
    ];

    expect(calculateFocusSessionStreak(sessions)).toBe(2);
  });
});

describe("calculateHighestStreak", () => {
  it("returns 0 for no sessions", () => {
    expect(calculateHighestStreak([])).toBe(0);
  });

  it("returns 1 for a single session", () => {
    const today = new Date();
    const sessions = [makeSession(dayStart(today))];
    expect(calculateHighestStreak(sessions)).toBe(1);
  });

  it("returns the longest consecutive streak", () => {
    const today = new Date();
    const yesterday = new Date(today);
    yesterday.setDate(yesterday.getDate() - 1);
    const twoDaysAgo = new Date(today);
    twoDaysAgo.setDate(twoDaysAgo.getDate() - 2);
    const fiveDaysAgo = new Date(today);
    fiveDaysAgo.setDate(fiveDaysAgo.getDate() - 5);
    const sixDaysAgo = new Date(today);
    sixDaysAgo.setDate(sixDaysAgo.getDate() - 6);

    const sessions = [
      makeSession(dayStart(today)),
      makeSession(dayStart(yesterday)),
      makeSession(dayStart(twoDaysAgo)),
      makeSession(dayStart(fiveDaysAgo)),
      makeSession(dayStart(sixDaysAgo)),
    ];

    expect(calculateHighestStreak(sessions)).toBe(3);
  });

  it("ignores non-focus sessions", () => {
    const today = new Date();
    const yesterday = new Date(today);
    yesterday.setDate(yesterday.getDate() - 1);

    const sessions = [
      makeSession(dayStart(today)),
      makeBreakSession(dayStart(yesterday)),
    ];

    expect(calculateHighestStreak(sessions)).toBe(1);
  });

  it("handles multiple separate streaks and returns the longest", () => {
    const today = new Date();
    const yesterday = new Date(today);
    yesterday.setDate(yesterday.getDate() - 1);
    const tenDaysAgo = new Date(today);
    tenDaysAgo.setDate(tenDaysAgo.getDate() - 10);
    const elevenDaysAgo = new Date(today);
    elevenDaysAgo.setDate(elevenDaysAgo.getDate() - 11);
    const twelveDaysAgo = new Date(today);
    twelveDaysAgo.setDate(twelveDaysAgo.getDate() - 12);
    const thirteenDaysAgo = new Date(today);
    thirteenDaysAgo.setDate(thirteenDaysAgo.getDate() - 13);

    const sessions = [
      makeSession(dayStart(today)),
      makeSession(dayStart(yesterday)),
      makeSession(dayStart(tenDaysAgo)),
      makeSession(dayStart(elevenDaysAgo)),
      makeSession(dayStart(twelveDaysAgo)),
      makeSession(dayStart(thirteenDaysAgo)),
    ];

    expect(calculateHighestStreak(sessions)).toBe(4);
  });
});
