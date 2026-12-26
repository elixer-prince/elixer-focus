import DesignPreview from "@/app/routes/dev/DesignPreview";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { createMemoryRouter, RouterProvider } from "react-router";

vi.mock("@/features/ui/navigation/Sidebar/Default/components/Index", () => ({
  default: () => <div data-testid="sidebar-preview">Shared sidebar</div>,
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
    expect(document.documentElement).toHaveAttribute("data-theme", "light");
  });

  it("changes to the player preview when its mode is selected", async () => {
    const user = userEvent.setup();
    renderPreview("?view=sidebar");

    await user.click(screen.getByRole("link", { name: "Player" }));

    expect(screen.queryByTestId("sidebar-preview")).not.toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Player" })).toHaveAttribute(
      "aria-current",
      "page",
    );
  });

  it("shows the sidebar in the composed shell mode", () => {
    renderPreview("?view=shell");

    expect(screen.getByTestId("sidebar-preview")).toBeInTheDocument();
    expect(screen.getByRole("main")).toBeInTheDocument();
  });

  it("provides a player only preview without duplicating shell components", () => {
    renderPreview("?view=player");

    expect(screen.queryByTestId("sidebar-preview")).not.toBeInTheDocument();
    expect(
      screen.getByText(
        /single shared player is shown in its floating position/i,
      ),
    ).toBeInTheDocument();
  });

  it("falls back to the composed shell for the removed navbar mode", () => {
    renderPreview("?view=navbar");

    expect(screen.getByText("Your workspace")).toBeInTheDocument();
    expect(
      screen.queryByRole("link", { name: "Navbar" }),
    ).not.toBeInTheDocument();
  });
});
