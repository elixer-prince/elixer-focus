import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import IdleDistractionPrompt from "@/features/countdown-timer/components/IdleDistractionPrompt";
import { dispatchTimerCommandWithResult } from "@/features/countdown-timer/services/timer-coordinator";
import { useSessionHistoryStore } from "@/features/countdown-timer/stores/session-history-store";
import { formatElapsedTime } from "@/utils/formatting";
import { vi } from "vitest";

vi.mock("@/features/countdown-timer/services/timer-coordinator", () => ({
  dispatchTimerCommandWithResult: vi.fn(),
}));

vi.mock("@/features/countdown-timer/components/NotificationStatus", () => ({
  default: () => null,
}));

describe("IdleDistractionPrompt", () => {
  const intervalId = "idle-open";
  let startedAt = 0;
  const requestNotificationPermission = vi.fn();
  const notificationStatus = {
    notificationPermission: "default" as NotificationPermission,
    notificationFailed: false,
    clearNotificationFailed: vi.fn(),
    requestNotificationPermission,
  };

  beforeEach(() => {
    startedAt = Date.now() - 60_000;
    vi.mocked(dispatchTimerCommandWithResult).mockReset();
    vi.mocked(dispatchTimerCommandWithResult).mockResolvedValue(undefined);
    requestNotificationPermission.mockReset();
    requestNotificationPermission.mockResolvedValue(undefined);
    useSessionHistoryStore.setState({
      trackedIntervals: [
        {
          id: intervalId,
          kind: "idle",
          startedAt,
          endedAt: null,
          sessionId: null,
          userId: null,
          createdAt: startedAt,
          updatedAt: startedAt,
        },
      ],
      idleReminderProgress: {
        [intervalId]: {
          accumulatedAwakeMilliseconds: 15 * 60_000,
          accountedThrough: Date.now(),
          reminded: true,
          acknowledged: false,
          notificationAttempted: false,
        },
      },
      distractionLogs: [],
    });
  });

  it("keeps the due prompt visible and does not announce live time changes", () => {
    render(<IdleDistractionPrompt notificationStatus={notificationStatus} />);

    expect(
      screen.getByRole("region", { name: "What Pulled You Away?" }),
    ).toBeVisible();
    expect(screen.getByText(formatElapsedTime(60))).toHaveAttribute(
      "aria-live",
      "off",
    );
  });

  it("acknowledges dismissal through the timer coordinator", async () => {
    render(<IdleDistractionPrompt notificationStatus={notificationStatus} />);

    fireEvent.click(
      screen.getByRole("button", { name: "Dismiss idle reminder" }),
    );

    await waitFor(() =>
      expect(dispatchTimerCommandWithResult).toHaveBeenCalledWith({
        type: "dismiss-idle-reminder",
        intervalId,
      }),
    );
  });

  it("requests notification permission only as part of starting Focus", async () => {
    render(<IdleDistractionPrompt notificationStatus={notificationStatus} />);

    fireEvent.click(screen.getByRole("button", { name: "Start Focus" }));

    await waitFor(() =>
      expect(dispatchTimerCommandWithResult).toHaveBeenCalledWith({
        type: "start-focus-from-idle",
      }),
    );
    expect(requestNotificationPermission).toHaveBeenCalledTimes(1);
    expect(
      requestNotificationPermission.mock.invocationCallOrder[0],
    ).toBeLessThan(
      vi.mocked(dispatchTimerCommandWithResult).mock.invocationCallOrder[0]!,
    );
  });
});
