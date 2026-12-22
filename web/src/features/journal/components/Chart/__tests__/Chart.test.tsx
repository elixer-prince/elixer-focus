import { afterEach, describe, expect, it, vi } from "vitest";

import { act, render, screen } from "@testing-library/react";

import FocusTimeChart from "@/features/journal/components/Chart/Index";
import { initialCalendarData } from "@/features/calendar/types/calendar";
import { useCalendarStore } from "@/features/calendar/stores/calendar-store";
import { addDays, startOfWeek } from "date-fns";

const chartState = vi.hoisted(() => ({
  sessions: [] as Array<{
    id: string;
    sessionType: "Focus" | "Short Break" | "Long Break";
    durationInSeconds: number;
    completedAt: number;
  }>,
  trackedIntervals: [] as Array<{
    id: string;
    kind: "idle" | "overrun";
    startedAt: number;
    endedAt: number | null;
    sessionId: string | null;
    userId: string | null;
    createdAt: number;
    updatedAt: number;
  }>,
  focusTimes: Array(7).fill(0) as number[],
}));

const themeColors = vi.hoisted(() => ({
  primary: "rgb(245, 190, 30)",
  secondary: "rgb(40, 190, 210)",
  accent: "rgb(180, 90, 210)",
  content: "rgb(245, 245, 245)",
}));

vi.mock("@/features/countdown-timer/stores/session-history-store", () => ({
  getTotalFocusTime: vi.fn(() => 0),
  useGetTotalFocusTimeForRanges: vi.fn(() => chartState.focusTimes),
  useSessions: vi.fn(() => chartState.sessions),
  useTrackedIntervals: vi.fn(() => chartState.trackedIntervals),
}));

vi.mock("@/utils/formatting", () => ({
  formatElapsedTime: vi.fn(() => "0s"),
}));

vi.mock("chart.js", () => ({
  Chart: { register: vi.fn() },
  CategoryScale: {},
  LinearScale: {},
  BarElement: {},
  Title: {},
  Tooltip: {},
  Legend: {},
}));

vi.mock("react-chartjs-2", () => ({
  Bar: ({
    data,
  }: {
    data: {
      labels: string[];
      datasets: { label: string; backgroundColor: string; data: number[] }[];
    };
  }) => (
    <div data-testid="chart-canvas">
      <span data-testid="chart-labels">{data.labels.join(",")}</span>
      {data.datasets.map((dataset) => (
        <span key={dataset.label}>
          <span>
            {dataset.label}: {dataset.backgroundColor}
          </span>
          <span data-testid={`chart-values-${dataset.label}`}>
            {dataset.data.join(",")}
          </span>
        </span>
      ))}
    </div>
  ),
}));

beforeEach(() => {
  chartState.sessions = [];
  chartState.trackedIntervals = [];
  chartState.focusTimes = Array(7).fill(0);
  useCalendarStore.setState({ ...initialCalendarData });
  vi.spyOn(window, "getComputedStyle").mockImplementation(
    () =>
      ({
        getPropertyValue: (property: string) => {
          switch (property) {
            case "--color-primary":
              return themeColors.primary;
            case "--color-secondary":
              return themeColors.secondary;
            case "--color-accent":
              return themeColors.accent;
            case "--color-base-content":
              return themeColors.content;
            default:
              return "";
          }
        },
      }) as CSSStyleDeclaration,
  );
});

afterEach(() => {
  vi.restoreAllMocks();
  vi.clearAllMocks();
  vi.useRealTimers();
});

describe("FocusTimeChart component", () => {
  it("renders the chart title", () => {
    render(<FocusTimeChart />);

    expect(screen.getByText("This Week")).toBeInTheDocument();
  });

  it("renders the chart canvas", () => {
    render(<FocusTimeChart />);

    expect(screen.getByTestId("chart-canvas")).toBeInTheDocument();
    expect(screen.queryByText(/Capped totals/)).not.toBeInTheDocument();
    expect(
      screen.getByText(`Focus Time: ${themeColors.primary}`),
    ).toBeInTheDocument();
    expect(
      screen.getByText(`Idle Time: ${themeColors.secondary}`),
    ).toBeInTheDocument();
    expect(
      screen.getByText(`Break Time: ${themeColors.accent}`),
    ).toBeInTheDocument();
  });

  it("includes overruns in focus and break totals and caps idle to the remaining day", () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date(2026, 0, 20, 12));

    const start = startOfWeek(new Date(), { weekStartsOn: 0 }).getTime();
    const end = addDays(new Date(start), 1).getTime();
    const focusCompletedAt = start + 2 * 60 * 60 * 1_000;
    const breakCompletedAt = start + 3 * 60 * 60 * 1_000;
    const focusSessionId = "focus-session";
    const breakSessionId = "break-session";
    chartState.focusTimes[0] = 2 * 60 * 60;
    chartState.sessions = [
      {
        id: focusSessionId,
        sessionType: "Focus",
        durationInSeconds: 2 * 60 * 60,
        completedAt: focusCompletedAt,
      },
      {
        id: breakSessionId,
        sessionType: "Short Break",
        durationInSeconds: 60 * 60,
        completedAt: breakCompletedAt,
      },
    ];
    chartState.trackedIntervals = [
      {
        id: "idle-1",
        kind: "idle",
        startedAt: start,
        endedAt: end,
        sessionId: null,
        userId: null,
        createdAt: start,
        updatedAt: end,
      },
      {
        id: "focus-overrun",
        kind: "overrun",
        startedAt: focusCompletedAt,
        endedAt: focusCompletedAt + 30 * 60 * 1_000,
        sessionId: focusSessionId,
        userId: null,
        createdAt: focusCompletedAt,
        updatedAt: focusCompletedAt + 30 * 60 * 1_000,
      },
      {
        id: "break-overrun",
        kind: "overrun",
        startedAt: breakCompletedAt,
        endedAt: breakCompletedAt + 10 * 60 * 1_000,
        sessionId: breakSessionId,
        userId: null,
        createdAt: breakCompletedAt,
        updatedAt: breakCompletedAt + 10 * 60 * 1_000,
      },
    ];

    render(<FocusTimeChart />);

    expect(
      screen.getByTestId("chart-values-Focus Time").textContent?.split(",")[0],
    ).toBe("9000");
    expect(
      screen.getByTestId("chart-values-Break Time").textContent?.split(",")[0],
    ).toBe("4200");
    expect(
      screen.getByTestId("chart-values-Idle Time").textContent?.split(",")[0],
    ).toBe(String((end - start) / 1_000 - 9000 - 4200));
  });

  it("caps combined focus, break, and idle totals at 24 hours", () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date(2026, 0, 20, 12));

    const start = startOfWeek(new Date(), { weekStartsOn: 0 }).getTime();
    const focusCompletedAt = start + 60 * 60 * 1_000;
    const breakCompletedAt = start + 2 * 60 * 60 * 1_000;
    const focusSessionId = "focus-session";
    const breakSessionId = "break-session";
    chartState.focusTimes[0] = 20 * 60 * 60;
    chartState.sessions = [
      {
        id: focusSessionId,
        sessionType: "Focus",
        durationInSeconds: 20 * 60 * 60,
        completedAt: focusCompletedAt,
      },
      {
        id: breakSessionId,
        sessionType: "Short Break",
        durationInSeconds: 2 * 60 * 60,
        completedAt: breakCompletedAt,
      },
    ];
    chartState.trackedIntervals = [
      {
        id: "idle-interval",
        kind: "idle",
        startedAt: start,
        endedAt: start + 2 * 60 * 60 * 1_000,
        sessionId: null,
        userId: null,
        createdAt: start,
        updatedAt: start + 2 * 60 * 60 * 1_000,
      },
      {
        id: "focus-overrun",
        kind: "overrun",
        startedAt: start + 20 * 60 * 60 * 1_000,
        endedAt: start + 23 * 60 * 60 * 1_000,
        sessionId: focusSessionId,
        userId: null,
        createdAt: start + 20 * 60 * 60 * 1_000,
        updatedAt: start + 23 * 60 * 60 * 1_000,
      },
      {
        id: "break-overrun",
        kind: "overrun",
        startedAt: start + 23 * 60 * 60 * 1_000,
        endedAt: start + 24 * 60 * 60 * 1_000,
        sessionId: breakSessionId,
        userId: null,
        createdAt: start + 23 * 60 * 60 * 1_000,
        updatedAt: start + 24 * 60 * 60 * 1_000,
      },
    ];

    render(<FocusTimeChart />);

    const focusTime = Number(
      screen.getByTestId("chart-values-Focus Time").textContent?.split(",")[0],
    );
    const breakTime = Number(
      screen.getByTestId("chart-values-Break Time").textContent?.split(",")[0],
    );
    const idleTime = Number(
      screen.getByTestId("chart-values-Idle Time").textContent?.split(",")[0],
    );

    expect(focusTime).toBe(23 * 60 * 60);
    expect(breakTime).toBe(60 * 60);
    expect(idleTime).toBe(0);
    expect(focusTime + breakTime + idleTime).toBeLessThanOrEqual(24 * 60 * 60);
    expect(screen.getByRole("status")).toHaveTextContent(
      "Capped totals on Sun",
    );
    expect(screen.getByRole("status")).toHaveTextContent(
      "may not match the original time allocation",
    );
  });

  it("uses the shared week start preference", () => {
    render(<FocusTimeChart />);

    expect(screen.getByTestId("chart-labels").textContent?.split(",")[0]).toBe(
      "Sun",
    );

    act(() => useCalendarStore.setState({ weekStartsOn: 1 }));

    expect(screen.getByTestId("chart-labels").textContent?.split(",")[0]).toBe(
      "Mon",
    );
  });
});
