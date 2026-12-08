import {
  createStableTimerTransitionId,
  createTrackedIntervalId,
} from "@/features/countdown-timer/utils/timer-identities";

describe("timer history identities", () => {
  it("creates a repeatable UUID for a shared transition", () => {
    const transitionId = createStableTimerTransitionId("run:run-1:completion");

    expect(transitionId).toBe(
      createStableTimerTransitionId("run:run-1:completion"),
    );
    expect(transitionId).toMatch(
      /^[0-9a-f]{8}-[0-9a-f]{4}-8[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/,
    );
  });

  it("keeps interval kinds and distinct transitions as distinct events", () => {
    const firstTransition = createStableTimerTransitionId("offline-command-1");
    const secondTransition = createStableTimerTransitionId("offline-command-2");

    expect(createTrackedIntervalId(firstTransition, "idle")).toBe(
      createTrackedIntervalId(firstTransition, "idle"),
    );
    expect(createTrackedIntervalId(firstTransition, "idle")).not.toBe(
      createTrackedIntervalId(firstTransition, "overrun"),
    );
    expect(createTrackedIntervalId(firstTransition, "idle")).not.toBe(
      createTrackedIntervalId(secondTransition, "idle"),
    );
  });
});
