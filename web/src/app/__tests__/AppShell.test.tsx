import AppShell from "@/app/layout/AppShell";
import DesignPreview from "@/app/routes/dev/DesignPreview";
import Sidebar from "@/features/ui/navigation/Sidebar/Default/components/Index";
import { act, fireEvent, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { createMemoryRouter, Link, RouterProvider } from "react-router";

vi.mock("@/features/music-player/components/Index", async () => {
  const { useSidebarLayout } = await import(
    "@/app/layout/SidebarLayoutContext"
  );

  const MockMusicPlayer = ({
    placement,
    theme,
  }: {
    placement: string;
    theme?: string;
  }) => {
    const { isCollapsed, isTransitioning } = useSidebarLayout();

    return (
      <div
        data-testid="music-player"
        data-placement={placement}
        data-theme={theme}
        hidden={
          placement === "hidden" ||
          (placement === "sidebar" && (isCollapsed || isTransitioning))
        }
      />
    );
  };

  return {
    default: MockMusicPlayer,
  };
});

vi.mock("@/features/ui/navigation/Navbar/components/Index", () => ({
  default: () => null,
}));

const Home = () => (
  <>
    <Sidebar />
    <Link to="/auth/login">Open auth</Link>
  </>
);
const Auth = () => <Link to="/">Return home</Link>;

const renderApp = (initialEntry = "/") => {
  const router = createMemoryRouter(
    [
      {
        path: "/",
        element: <AppShell />,
        children: [
          { id: "default-app", index: true, element: <Home /> },
          { id: "auth", path: "auth/login", element: <Auth /> },
          { id: "settings", path: "settings", element: <div>Settings</div> },
          {
            id: "design-preview",
            path: "dev/design-preview",
            element: <DesignPreview />,
          },
        ],
      },
    ],
    { initialEntries: [initialEntry] },
  );

  render(<RouterProvider router={router} />);

  return router;
};

describe("AppShell music player placement", () => {
  it("reveals the sidebar player shortly before the sidebar finishes opening", () => {
    vi.useFakeTimers();

    try {
      renderApp();

      const player = screen.getByTestId("music-player");
      fireEvent.click(screen.getByRole("button", { name: "Collapse sidebar" }));
      expect(player).not.toBeVisible();

      fireEvent.click(screen.getByRole("button", { name: "Expand sidebar" }));

      act(() => vi.advanceTimersByTime(449));
      expect(player).not.toBeVisible();

      act(() => vi.advanceTimersByTime(1));
      expect(player).toBeVisible();
    } finally {
      vi.useRealTimers();
    }
  });

  it("keeps the player mounted while navigating between route groups", async () => {
    const user = userEvent.setup();
    renderApp();

    const player = screen.getByTestId("music-player");
    expect(player).toHaveAttribute("data-placement", "sidebar");

    await user.click(screen.getByRole("link", { name: "Open auth" }));

    expect(screen.getByTestId("music-player")).toBe(player);
    expect(player).toHaveAttribute("data-placement", "floating");
  });

  it("toggles the sidebar accessibly and keeps its state through navigation", async () => {
    const user = userEvent.setup();
    renderApp();

    const shell = document.querySelector(".app-shell");
    const sidebar = screen.getByRole("navigation", { name: "Main navigation" });
    const player = screen.getByTestId("music-player");

    await user.click(screen.getByRole("button", { name: "Collapse sidebar" }));

    expect(shell).toHaveAttribute("data-sidebar-collapsed", "true");
    expect(sidebar).toHaveAttribute("data-collapsed", "true");
    expect(
      screen.getByRole("button", { name: "Expand sidebar" }),
    ).toHaveAttribute("aria-expanded", "false");
    expect(screen.getByRole("link", { name: "Home" })).toBeInTheDocument();

    await user.click(screen.getByRole("link", { name: "Open auth" }));
    expect(shell).toHaveAttribute("data-sidebar-collapsed", "true");
    expect(player).toHaveAttribute("data-placement", "floating");

    await user.click(screen.getByRole("link", { name: "Return home" }));
    expect(shell).toHaveAttribute("data-sidebar-collapsed", "true");
  });

  it("starts expanded when the app shell is mounted again", () => {
    renderApp();

    expect(
      screen.getByRole("button", { name: "Collapse sidebar" }),
    ).toHaveAttribute("aria-expanded", "true");
  });

  it("allows the sidebar to toggle in the development preview", async () => {
    const user = userEvent.setup();
    renderApp("/dev/design-preview?view=sidebar");

    await user.click(screen.getByRole("button", { name: "Collapse sidebar" }));

    expect(
      screen.getByRole("button", { name: "Expand sidebar" }),
    ).toHaveAttribute("aria-expanded", "false");
    expect(document.querySelector(".app-shell")).toHaveAttribute(
      "data-sidebar-collapsed",
      "true",
    );
  });

  it("shows collapsed link labels on hover and keyboard focus", async () => {
    const user = userEvent.setup();
    renderApp();

    await user.click(screen.getByRole("button", { name: "Collapse sidebar" }));
    const homeLink = screen.getByRole("link", { name: "Home" });

    await user.hover(homeLink);
    expect(screen.getByTestId("sidebar-link-tooltip")).toHaveTextContent(
      "Home",
    );

    await user.unhover(homeLink);
    await user.tab();
    expect(screen.getByTestId("sidebar-link-tooltip")).toHaveTextContent(
      "Home",
    );
  });

  it.each(["/auth/login", "/settings"])(
    "keeps the player floating at %s",
    (pathname) => {
      renderApp(pathname);

      expect(screen.getByTestId("music-player")).toHaveAttribute(
        "data-placement",
        "floating",
      );
    },
  );

  it.each([
    ["sidebar", "hidden"],
    ["navbar", "hidden"],
    ["player", "floating"],
    ["shell", "sidebar"],
  ])("selects %s placement for the matching preview", (view, placement) => {
    renderApp(`/dev/design-preview?view=${view}`);

    expect(screen.getByTestId("music-player")).toHaveAttribute(
      "data-placement",
      placement,
    );
  });
});
