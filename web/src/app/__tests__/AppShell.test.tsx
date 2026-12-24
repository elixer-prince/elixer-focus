import AppShell from "@/app/layout/AppShell";
import DesignPreview from "@/app/routes/dev/DesignPreview";
import Sidebar from "@/features/ui/navigation/Sidebar/Default/components/Index";
import { fireEvent, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { createMemoryRouter, Link, RouterProvider } from "react-router";

vi.mock("@/features/music-player/components/Index", async () => {
  const MockMusicPlayer = ({
    placement,
    theme,
  }: {
    placement: string;
    theme?: string;
  }) => {
    return (
      <div
        data-testid="music-player"
        data-placement={placement}
        data-theme={theme}
        hidden={placement === "hidden"}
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
  it("keeps the compact player reachable while the rail is collapsed", () => {
    renderApp();

    const player = screen.getByTestId("music-player");
    expect(player).toHaveAttribute("data-placement", "sidebar");
    expect(player).not.toHaveAttribute("hidden");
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

  it("starts collapsed and has no explicit sidebar toggle", () => {
    renderApp();

    const shell = document.querySelector(".app-shell");
    const sidebar = screen.getByRole("navigation", { name: "Main navigation" });

    expect(shell).toHaveAttribute("data-sidebar-expanded", "false");
    expect(sidebar).toHaveAttribute("data-expanded", "false");
    expect(
      screen.queryByRole("button", { name: /sidebar/i }),
    ).not.toBeInTheDocument();
  });

  it("uses the same dark surface as the page for the sidebar", () => {
    renderApp();

    const sidebar = screen.getByRole("navigation", { name: "Main navigation" });

    expect(sidebar).toHaveClass("bg-base-300");
    expect(sidebar).not.toHaveClass("bg-base-100/80");
  });

  it("opens the navigation overlay on hover and keyboard focus", () => {
    renderApp();

    const sidebar = screen.getByRole("navigation", { name: "Main navigation" });
    const feedLink = screen.getByRole("link", { name: "Feed" });

    fireEvent.mouseEnter(sidebar);
    expect(sidebar).toHaveAttribute("data-expanded", "true");
    fireEvent.mouseLeave(sidebar);
    expect(sidebar).toHaveAttribute("data-expanded", "false");

    vi.spyOn(feedLink, "matches").mockReturnValue(true);
    fireEvent.focus(feedLink);
    expect(sidebar).toHaveAttribute("data-expanded", "true");
    fireEvent.blur(feedLink, { relatedTarget: document.body });
    expect(sidebar).toHaveAttribute("data-expanded", "false");
  });

  it("opens the sidebar overlay in the development preview on focus", () => {
    renderApp("/dev/design-preview?view=sidebar");

    const feedLink = screen.getByRole("link", { name: "Feed" });
    const sidebar = screen.getByRole("navigation", { name: "Main navigation" });

    vi.spyOn(feedLink, "matches").mockReturnValue(true);
    fireEvent.focus(feedLink);
    expect(sidebar).toHaveAttribute("data-expanded", "true");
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

  it("keeps the compact player visible in the composed preview", () => {
    renderApp("/dev/design-preview?view=shell");

    const player = screen.getByTestId("music-player");
    expect(player).toHaveAttribute("data-placement", "sidebar");
    expect(player).not.toHaveAttribute("hidden");
  });
});
