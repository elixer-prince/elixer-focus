import SidebarLayoutProvider from "@/app/layout/SidebarLayoutProvider";
import Sidebar from "@/features/ui/navigation/Sidebar/Default/components/Index";
import { fireEvent, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter, useLocation } from "react-router";

const LocationDisplay = () => {
  const location = useLocation();
  const state = location.state as {
    backgroundLocation?: string;
    settingsModalDepth?: number;
  } | null;

  return (
    <output
      data-testid="location-state"
      data-pathname={location.pathname}
      data-background-location={state?.backgroundLocation}
      data-settings-modal-depth={state?.settingsModalDepth}
    />
  );
};

describe("Default Sidebar", () => {
  const renderSidebar = (initialEntry = "/") =>
    render(
      <MemoryRouter initialEntries={[initialEntry]}>
        <SidebarLayoutProvider>
          <Sidebar />
          <LocationDisplay />
        </SidebarLayoutProvider>
      </MemoryRouter>,
    );
  const links = [
    { path: "/", label: "Home" },
    { path: "/live", label: "Live" },
    { path: "/my/timer", label: "Timer" },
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
    expect(screen.getByRole("link", { name: "Settings" })).toHaveAttribute(
      "href",
      "/settings/timer",
    );
    expect(
      screen.queryByRole("link", { name: "Tasks" }),
    ).not.toBeInTheDocument();
  });

  it("opens Settings over the current route", async () => {
    const user = userEvent.setup();
    renderSidebar("/my/timer?focus=today#timer");

    await user.click(screen.getByRole("link", { name: "Settings" }));

    const location = screen.getByTestId("location-state");
    expect(location).toHaveAttribute("data-pathname", "/settings/timer");
    expect(location).toHaveAttribute(
      "data-background-location",
      "/my/timer?focus=today#timer",
    );
    expect(location).toHaveAttribute("data-settings-modal-depth", "1");
  });

  it("keeps the brand mark visible while collapsed and reveals the wordmark when expanded", () => {
    renderSidebar();

    const sidebar = screen.getByRole("navigation", { name: "Main navigation" });
    const logo = screen.getByRole("link", { name: "Elixer Focus logo" });
    const mark = logo.querySelector("svg");
    const wordmark = screen.getByText("Elixer Focus");

    expect(logo).toHaveClass("ps-(--sidebar-link-padding-inline)");
    expect(mark).toHaveAttribute("aria-hidden", "true");
    expect(mark).toHaveClass("text-primary");
    expect(mark).toHaveClass("group-hover/logo:scale-[1.03]");
    expect(wordmark).toHaveClass("min-w-0");
    expect(wordmark).toHaveClass("max-w-0");
    expect(wordmark).toHaveClass(
      "group-data-[expanded=true]/sidebar:max-w-(--sidebar-link-label-max-width)",
      "transition-[max-width]",
    );
    expect(wordmark).not.toHaveClass("-translate-x-2");
    expect(wordmark).not.toHaveClass(
      "group-data-[expanded=true]/sidebar:translate-x-0",
    );

    fireEvent.mouseEnter(sidebar);

    expect(sidebar).toHaveAttribute("data-expanded", "true");
  });

  it("reveals link labels without shifting their text horizontally", () => {
    renderSidebar();

    const linkLabel = screen.getByText("Home");

    expect(linkLabel).toHaveClass("transition-[max-width]");
    expect(linkLabel).not.toHaveClass("-translate-x-2");
    expect(linkLabel).not.toHaveClass(
      "group-data-[expanded=false]/sidebar:-translate-x-2",
    );
    expect(linkLabel).not.toHaveClass(
      "group-data-[expanded=true]/sidebar:translate-x-0",
    );
  });

  it("opens on pointer hover and closes when the pointer leaves", () => {
    renderSidebar();

    const sidebar = screen.getByRole("navigation", { name: "Main navigation" });
    fireEvent.mouseEnter(sidebar);

    expect(sidebar).toHaveAttribute("data-expanded", "true");

    fireEvent.mouseLeave(sidebar);

    expect(sidebar).toHaveAttribute("data-expanded", "false");
  });

  it("closes after pointer interaction leaves a focused navigation link", async () => {
    const user = userEvent.setup();
    renderSidebar();

    const sidebar = screen.getByRole("navigation", { name: "Main navigation" });
    const journalLink = screen.getByRole("link", { name: "Journal" });
    await user.click(journalLink);
    expect(document.activeElement).toBe(journalLink);
    fireEvent.mouseLeave(sidebar);

    expect(sidebar).toHaveAttribute("data-expanded", "false");
  });

  it("opens on keyboard focus and stays open while either focus or hover remains", async () => {
    const user = userEvent.setup();
    renderSidebar();

    const sidebar = screen.getByRole("navigation", { name: "Main navigation" });

    fireEvent.mouseEnter(sidebar);
    await user.tab();
    const focusedElement = document.activeElement as HTMLElement;
    expect(sidebar.contains(focusedElement)).toBe(true);
    vi.spyOn(focusedElement, "matches").mockReturnValue(true);
    fireEvent.focus(focusedElement);
    fireEvent.mouseLeave(sidebar);

    expect(sidebar).toHaveAttribute("data-expanded", "true");

    await user.tab({ shift: true });

    expect(sidebar).toHaveAttribute("data-expanded", "false");
  });
});
