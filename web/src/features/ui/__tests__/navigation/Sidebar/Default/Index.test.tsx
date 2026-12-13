import SidebarLayoutProvider from "@/app/layout/SidebarLayoutProvider";
import Sidebar from "@/features/ui/navigation/Sidebar/Default/components/Index";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router";

describe("Default Sidebar", () => {
  const links = [
    { path: "/", label: "Home" },
    { path: "/my/journal", label: "Journal" },
    { path: "/my/brain-dump", label: "Brain dump" },
    { path: "/my/calendar", label: "Calendar" },
    { path: "/my/profile", label: "Profile" },
  ];

  it("should render a sidebar element", () => {
    render(
      <MemoryRouter initialEntries={["/"]}>
        <SidebarLayoutProvider>
          <Sidebar />
        </SidebarLayoutProvider>
      </MemoryRouter>,
    );

    const sidebar = screen.getByRole("navigation");

    expect(sidebar).toBeInTheDocument();
  });

  it("smoothly transitions its width", () => {
    render(
      <MemoryRouter initialEntries={["/"]}>
        <SidebarLayoutProvider>
          <Sidebar />
        </SidebarLayoutProvider>
      </MemoryRouter>,
    );

    expect(screen.getByRole("navigation")).toHaveClass(
      "transition-[width]",
      "duration-500",
    );
    const toggleIcon = screen
      .getByRole("button", { name: "Collapse sidebar" })
      .querySelector("svg");

    expect(toggleIcon).toHaveClass("transition-transform", "duration-500");
  });

  it("should display the correct links", () => {
    render(
      <MemoryRouter initialEntries={["/"]}>
        <SidebarLayoutProvider>
          <Sidebar />
        </SidebarLayoutProvider>
      </MemoryRouter>,
    );

    links.forEach(({ label, path }) => {
      const linkElement = screen.getByRole("link", { name: label });
      expect(linkElement).toBeInTheDocument();
      expect(linkElement).toHaveAttribute("href", path);
    });
  });

  it("keeps sidebar link labels on one clipped line while the sidebar closes", () => {
    render(
      <MemoryRouter initialEntries={["/"]}>
        <SidebarLayoutProvider>
          <Sidebar />
        </SidebarLayoutProvider>
      </MemoryRouter>,
    );

    expect(screen.getByRole("link", { name: "Brain dump" })).toHaveClass(
      "min-w-0",
      "overflow-hidden",
      "whitespace-nowrap",
    );
  });

  it("hides the logo when the sidebar is collapsed", async () => {
    const user = userEvent.setup();

    render(
      <MemoryRouter initialEntries={["/"]}>
        <SidebarLayoutProvider>
          <Sidebar />
        </SidebarLayoutProvider>
      </MemoryRouter>,
    );

    await user.click(screen.getByRole("button", { name: "Collapse sidebar" }));

    expect(
      screen.queryByRole("link", { name: "Elixer Focus logo" }),
    ).not.toBeInTheDocument();
  });

  it("keeps the logo title on one clipped line while the sidebar closes", () => {
    render(
      <MemoryRouter initialEntries={["/"]}>
        <SidebarLayoutProvider>
          <Sidebar />
        </SidebarLayoutProvider>
      </MemoryRouter>,
    );

    expect(screen.getByRole("link", { name: "Elixer Focus logo" })).toHaveClass(
      "min-w-0",
      "overflow-hidden",
      "whitespace-nowrap",
    );
  });
});
