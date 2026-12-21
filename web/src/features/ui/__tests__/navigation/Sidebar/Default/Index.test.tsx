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
    { path: "/my/journal", label: "Journal" },
    { path: "/my/brain-dump", label: "Brain dump" },
    { path: "/my/calendar", label: "Calendar" },
    { path: "/my/profile", label: "Profile" },
  ];

  it("should render a sidebar element", () => {
    renderSidebar();

    const sidebar = screen.getByRole("navigation", { name: "Main navigation" });

    expect(sidebar).toBeInTheDocument();
  });

  it("starts as an icon rail and keeps the existing navigation links", () => {
    renderSidebar();

    const sidebar = screen.getByRole("navigation", { name: "Main navigation" });
    expect(sidebar).toHaveAttribute("data-expanded", "false");
    expect(
      screen.queryByRole("button", { name: /sidebar/i }),
    ).not.toBeInTheDocument();

    links.forEach(({ label, path }) => {
      const linkElement = screen.getByRole("link", { name: label });
      expect(linkElement).toBeInTheDocument();
      expect(linkElement).toHaveAttribute("href", path);
    });
    expect(
      screen.queryByRole("link", { name: "Tasks" }),
    ).not.toBeInTheDocument();
  });

  it("opens on pointer hover and closes when the pointer leaves", () => {
    renderSidebar();

    const sidebar = screen.getByRole("navigation", { name: "Main navigation" });
    fireEvent.mouseEnter(sidebar);

    expect(sidebar).toHaveAttribute("data-expanded", "true");

    fireEvent.mouseLeave(sidebar);

    expect(sidebar).toHaveAttribute("data-expanded", "false");
  });

  it("opens on keyboard focus and stays open while either focus or hover remains", () => {
    renderSidebar();

    const sidebar = screen.getByRole("navigation", { name: "Main navigation" });
    const homeLink = screen.getByRole("link", { name: "Home" });

    fireEvent.mouseEnter(sidebar);
    fireEvent.focus(homeLink);
    fireEvent.mouseLeave(sidebar);

    expect(sidebar).toHaveAttribute("data-expanded", "true");

    fireEvent.blur(homeLink, { relatedTarget: document.body });

    expect(sidebar).toHaveAttribute("data-expanded", "false");
  });
});
