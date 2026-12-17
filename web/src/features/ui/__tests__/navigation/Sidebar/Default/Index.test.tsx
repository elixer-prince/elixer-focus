import SidebarLayoutProvider from "@/app/layout/SidebarLayoutProvider";
import Sidebar from "@/features/ui/navigation/Sidebar/Default/components/Index";
import { fireEvent, render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router";

describe("Default Sidebar", () => {
  const renderSidebar = (initialEntry = "/") =>
    render(
      <MemoryRouter initialEntries={[initialEntry]}>
        <SidebarLayoutProvider>
          <Sidebar />
        </SidebarLayoutProvider>
      </MemoryRouter>,
    );
  const links = [
    { path: "/", label: "Home" },
    { path: "/my/profile", label: "Profile" },
    // { path: "/journal", label: "Journal" },
  ];

  it("should render a sidebar element", () => {
    renderSidebar();

    const sidebar = screen.getByRole("navigation", { name: "Main navigation" });

    expect(sidebar).toBeInTheDocument();
  });

  it("should display the correct links", () => {
    renderSidebar();

    links.forEach(({ label, path }) => {
      const linkElement = screen.getByRole("link", { name: label });
      expect(linkElement).toBeInTheDocument();
      expect(linkElement).toHaveAttribute("href", path);
    });
    expect(
      screen.queryByRole("link", { name: "Tasks" }),
    ).not.toBeInTheDocument();
  });

  it("should collapse and expand the sidebar", () => {
    renderSidebar();

    fireEvent.click(screen.getByRole("button", { name: "Collapse sidebar" }));

    expect(
      screen.getByRole("navigation", { name: "Main navigation" }),
    ).toHaveAttribute("data-collapsed", "true");
    expect(
      screen.getByRole("button", { name: "Expand sidebar" }),
    ).toHaveAttribute("aria-expanded", "false");
  });
});
