import { calculateFocusSessionStreak } from "@/utils/streak";
import type { CompletedSession } from "@/features/countdown-timer/types/completed-session";

const makeSession = (completedAt: number): CompletedSession => ({
  id: `session-${completedAt}`,
  sessionType: "Focus",
  durationInSeconds: 1500,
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
