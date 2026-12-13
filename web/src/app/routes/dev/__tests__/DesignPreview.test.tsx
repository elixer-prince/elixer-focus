import DesignPreview from "@/app/routes/dev/DesignPreview";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { createMemoryRouter, RouterProvider } from "react-router";

vi.mock("@/features/ui/navigation/Sidebar/Default/components/Index", () => ({
  default: () => <div data-testid="sidebar-preview">Shared sidebar</div>,
}));

vi.mock("@/features/ui/navigation/Navbar/components/Index", () => ({
  default: ({ hasSidebar }: { hasSidebar?: boolean }) => (
    <div
      data-testid="navbar-preview"
      data-has-sidebar={hasSidebar ? "true" : "false"}
    >
      Shared navbar
    </div>
  ),
}));

const renderPreview = (search = "") => {
  const router = createMemoryRouter(
    [{ path: "/dev/design-preview", element: <DesignPreview /> }],
    { initialEntries: [`/dev/design-preview${search}`] },
  );

  render(<RouterProvider router={router} />);

  return router;
};

describe("DesignPreview", () => {
  it("shows one selected shared component with the dark theme scoped locally", () => {
    document.documentElement.dataset.theme = "light";
    renderPreview("?view=sidebar");

    expect(screen.getByTestId("design-preview")).toHaveAttribute(
      "data-theme",
      "dark",
    );
    expect(screen.getByTestId("sidebar-preview")).toBeInTheDocument();
    expect(screen.queryByTestId("navbar-preview")).not.toBeInTheDocument();
    expect(document.documentElement).toHaveAttribute("data-theme", "light");
  });

  it("changes to a single navbar preview when its mode is selected", async () => {
    const user = userEvent.setup();
    renderPreview("?view=sidebar");

    await user.click(screen.getByRole("link", { name: "Navbar" }));

    expect(screen.queryByTestId("sidebar-preview")).not.toBeInTheDocument();
    expect(screen.getByTestId("navbar-preview")).toHaveAttribute(
      "data-has-sidebar",
      "false",
    );
    expect(screen.getByRole("link", { name: "Navbar" })).toHaveAttribute(
      "aria-current",
      "page",
    );
  });

  it("shows the sidebar and navbar together only in shell mode", () => {
    renderPreview("?view=shell");

    expect(screen.getByTestId("sidebar-preview")).toBeInTheDocument();
    expect(screen.getByTestId("navbar-preview")).toHaveAttribute(
      "data-has-sidebar",
      "true",
    );
    expect(screen.getByRole("main")).toBeInTheDocument();
  });

  it("provides a player only preview without duplicating shell components", () => {
    renderPreview("?view=player");

    expect(screen.queryByTestId("sidebar-preview")).not.toBeInTheDocument();
    expect(screen.queryByTestId("navbar-preview")).not.toBeInTheDocument();
    expect(
      screen.getByText(
        /single shared player is shown in its floating position/i,
      ),
    ).toBeInTheDocument();
  });
});
