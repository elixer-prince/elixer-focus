import DefaultLayout from "@/app/layout/Default";
import { render, screen } from "@testing-library/react";
import { createMemoryRouter, RouterProvider, useLocation } from "react-router";

vi.mock("@/features/countdown-timer/components/TimerModal", () => ({
  default: () => null,
}));

vi.mock("@/features/calendar/services/calendar-coordinator", () => ({
  startCalendarCoordinator: () => () => {},
}));

vi.mock("@/features/journal/components/SessionReflection/Modal", () => ({
  default: () => null,
}));

vi.mock("@/stores", () => ({
  startBrainDumpCoordinator: () => () => {},
  startSleepScheduleCoordinator: () => () => {},
}));

vi.mock("@/features/auth/components/AuthStorageNotice", () => ({
  default: () => null,
}));

vi.mock("@/features/ui/navigation/Sidebar/Default/components/Index", () => ({
  default: () => null,
}));

vi.mock("@/features/tasks/components/TaskDrawer/Index", () => ({
  default: ({ isOpen }: { isOpen: boolean }) => (
    <div data-testid="task-drawer" data-open={isOpen} />
  ),
}));

vi.mock("react-hot-toast", () => ({
  Toaster: () => null,
}));

const LocationState = () => {
  const { pathname, search, state } = useLocation();
  return (
    <output data-testid="location-state">
      {JSON.stringify({ pathname, search, state })}
    </output>
  );
};

describe("DefaultLayout task drawer state", () => {
  it("smoothly follows the sidebar width", () => {
    const router = createMemoryRouter(
      [
        {
          path: "/",
          element: <DefaultLayout />,
          children: [{ index: true, element: null }],
        },
      ],
      { initialEntries: ["/"] },
    );

    render(<RouterProvider router={router} />);

    const main = screen.getByRole("main");
    expect(main).not.toHaveClass("mt-(--settings-mobile-navigation-height)");
    expect(main).toHaveClass(
      "transition-[margin-left,color,background-color,border-color,outline-color,text-decoration-color,fill,stroke,--tw-gradient-from,--tw-gradient-via,--tw-gradient-to]",
      "duration-500",
    );
  });

  it("opens from a one time navigation flag and removes the flag", async () => {
    const router = createMemoryRouter(
      [
        {
          path: "/",
          element: <DefaultLayout />,
          children: [{ index: true, element: <LocationState /> }],
        },
      ],
      {
        initialEntries: [{ pathname: "/", state: { openTaskDrawer: true } }],
      },
    );

    render(<RouterProvider router={router} />);

    expect(await screen.findByTestId("task-drawer")).toHaveAttribute(
      "data-open",
      "true",
    );
    expect(screen.getByTestId("location-state")).toHaveTextContent(
      JSON.stringify({ pathname: "/", search: "", state: null }),
    );
  });
});
