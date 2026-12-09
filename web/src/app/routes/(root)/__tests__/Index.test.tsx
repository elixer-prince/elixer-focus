import HomeRoute from "@/app/routes/(root)/Index";
import { fireEvent, render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router";

const mockOpenTaskDrawer = vi.hoisted(() => vi.fn());

// Mocks

vi.mock("@/features/countdown-timer/components/Index", () => ({
  default: () => <div data-testid="countdown-timer" />,
}));

vi.mock("@/features/countdown-timer/stores/countdown-store", () => ({
  useTimerRunning: vi.fn(() => false),
}));

vi.mock("@/hooks/usePageTitle", () => ({
  default: vi.fn(() => ({
    updatePageTitle: vi.fn(),
  })),
}));

vi.mock("@/features/tasks/context/useOpenTaskDrawer", () => ({
  useOpenTaskDrawer: () => mockOpenTaskDrawer,
  default: () => mockOpenTaskDrawer,
}));

// Teardown

afterEach(() => {
  vi.clearAllMocks();
});

// Test Suite

describe("Home page", () => {
  it("keeps the timer and moves task management into the shared drawer", () => {
    render(
      <MemoryRouter>
        <HomeRoute />
      </MemoryRouter>,
    );

    expect(screen.getByTestId("countdown-timer")).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: "Open tasks" }),
    ).toBeInTheDocument();
    expect(
      screen.queryByRole("list", { name: /tasks/i }),
    ).not.toBeInTheDocument();
  });

  it("opens the shared task drawer from the timer page", () => {
    render(
      <MemoryRouter>
        <HomeRoute />
      </MemoryRouter>,
    );

    fireEvent.click(screen.getByRole("button", { name: "Open tasks" }));
    expect(mockOpenTaskDrawer).toHaveBeenCalledOnce();
  });
});
