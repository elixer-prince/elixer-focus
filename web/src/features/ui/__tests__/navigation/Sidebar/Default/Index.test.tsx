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

  it("uses a named width property for sidebar link labels", () => {
    render(
      <MemoryRouter initialEntries={["/"]}>
        <SidebarLayoutProvider>
          <Sidebar />
        </SidebarLayoutProvider>
      </MemoryRouter>,
    );

    const label = screen
      .getByRole("link", { name: "Brain dump" })
      .querySelector("span");

    expect(label).toHaveClass("max-w-(--sidebar-link-label-max-width)");
    expect(label).not.toHaveClass("max-w-[20rem]");
  });

  it("shrinks sidebar link labels beside their icons while the sidebar closes", async () => {
    const user = userEvent.setup();

    render(
      <MemoryRouter initialEntries={["/"]}>
        <SidebarLayoutProvider>
          <Sidebar />
        </SidebarLayoutProvider>
      </MemoryRouter>,
    );

    const label = screen
      .getByRole("link", { name: "Brain dump" })
      .querySelector("span");

    await user.click(screen.getByRole("button", { name: "Collapse sidebar" }));

    expect(label).toHaveClass(
      "transition-[max-width,opacity]",
      "duration-500",
      "group-data-[collapsed=true]/sidebar:max-w-0",
    );
    expect(label).not.toHaveClass("absolute");
    expect(
      screen.getByRole("link", { name: "Brain dump" }),
    ).toBeInTheDocument();
  });

  it("keeps sidebar links left aligned while they close", async () => {
    const user = userEvent.setup();

    render(
      <MemoryRouter initialEntries={["/"]}>
        <SidebarLayoutProvider>
          <Sidebar />
        </SidebarLayoutProvider>
      </MemoryRouter>,
    );

    const link = screen.getByRole("link", { name: "Brain dump" });

    await user.click(screen.getByRole("button", { name: "Collapse sidebar" }));

    expect(link).not.toHaveClass(
      "group-data-[collapsed=true]/sidebar:justify-center",
    );
  });

  it("portals collapsed link tooltips into the app shell", async () => {
    const user = userEvent.setup();

    render(
      <MemoryRouter initialEntries={["/"]}>
        <SidebarLayoutProvider>
          <Sidebar />
        </SidebarLayoutProvider>
      </MemoryRouter>,
    );

    await user.click(screen.getByRole("button", { name: "Collapse sidebar" }));
    await user.hover(screen.getByRole("link", { name: "Brain dump" }));

    const tooltip = screen.getByTestId("sidebar-link-tooltip");
    const appShell = screen
      .getByRole("navigation", { name: "Main navigation" })
      .closest(".app-shell");

    expect(appShell).toHaveAttribute("data-sidebar-collapsed", "true");
    expect(tooltip.parentElement).toBe(appShell);
    expect(tooltip).toHaveClass("z-50");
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
