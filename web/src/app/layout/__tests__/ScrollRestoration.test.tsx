import { act, render } from "@testing-library/react";
import AuthLayout from "@/app/layout/Auth";
import DefaultLayout from "@/app/layout/Default";
import SettingsLayout from "@/app/layout/Settings";
import { createMemoryRouter, RouterProvider } from "react-router";
import type { ComponentType } from "react";

vi.mock("@/features/countdown-timer/components/TimerModal", () => ({
  default: () => null,
}));
vi.mock("@/features/journal/components/SessionReflection/Modal", () => ({
  default: () => null,
}));
vi.mock("@/features/ui/navigation/Navbar/components/Index", () => ({
  default: () => null,
}));
vi.mock("@/features/ui/navigation/Sidebar/Default/components/Index", () => ({
  default: () => null,
}));
vi.mock("@/features/ui/navigation/Sidebar/Settings/components/Index", () => ({
  default: () => null,
}));
vi.mock("@/features/auth/components/AuthStorageNotice", () => ({
  default: () => null,
}));
vi.mock("@/features/ui/navigation/NavLogo", () => ({
  default: () => null,
}));
vi.mock("react-hot-toast", () => ({
  Toaster: () => null,
}));
vi.mock("@/features/calendar/services/calendar-coordinator", () => ({
  startCalendarCoordinator: () => () => {},
}));
vi.mock("@/features/tasks/components/TaskDrawer/Index", () => ({
  default: () => null,
}));
vi.mock("@/stores", () => ({
  startBrainDumpCoordinator: () => () => {},
  startSleepScheduleCoordinator: () => () => {},
}));

const layouts: Array<[string, ComponentType]> = [
  ["DefaultLayout", DefaultLayout],
  ["AuthLayout", AuthLayout],
  ["SettingsLayout", SettingsLayout],
];

const renderAt = (Layout: ComponentType) => {
  const router = createMemoryRouter(
    [
      {
        path: "/",
        element: <Layout />,
        children: [
          { index: true, element: <div>First page</div> },
          { path: "other", element: <div>Second page</div> },
        ],
      },
    ],
    { initialEntries: ["/"] },
  );

  render(<RouterProvider router={router} />);
  return router;
};

describe("layout scroll restoration", () => {
  beforeEach(() => {
    window.scrollTo = vi.fn();
    window.history.scrollRestoration = "auto";
  });

  it.each(layouts)(
    "%s scrolls to the top on a new navigation",
    async (_name, Layout) => {
      const router = renderAt(Layout);
      vi.mocked(window.scrollTo).mockClear();

      await act(async () => {
        await router.navigate("/other");
      });

      expect(window.scrollTo).toHaveBeenCalledWith(0, 0);
    },
  );

  it.each(layouts)(
    "%s restores the saved position on back navigation",
    async (_name, Layout) => {
      const router = renderAt(Layout);
      Object.defineProperty(window, "scrollY", {
        value: 480,
        configurable: true,
      });

      await act(async () => {
        await router.navigate("/other");
      });
      await act(async () => {
        await router.navigate(-1);
      });

      expect(window.scrollTo).toHaveBeenCalledWith(0, 480);
    },
  );
});
