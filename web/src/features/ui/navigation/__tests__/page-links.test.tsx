import { fireEvent, render, screen, within } from "@testing-library/react";
import { MemoryRouter } from "react-router";
import Sidebar from "@/features/ui/navigation/Sidebar/Default/components/Index";
import SettingsSidebar from "@/features/ui/navigation/Sidebar/Settings/components/Index";
import HamburgerMenu from "@/features/ui/navigation/Navbar/components/HamburgerMenu";
import MobileLinkContainer from "@/features/ui/navigation/Navbar/components/MobileLinkContainer";
import { defaultLinks } from "@/features/ui/navigation/Sidebar/Default/constants/links";
import { useNavbarStore } from "@/features/ui/navigation/Navbar/stores/navbar-store";
import { AuthProvider } from "@/features/auth/context/AuthContext";
import SidebarLayoutProvider from "@/app/layout/SidebarLayoutProvider";

const expectedLinks = [
  ["Home", "/"],
  ["Journal", "/my/journal"],
  ["Brain dump", "/my/brain-dump"],
  ["Calendar", "/my/calendar"],
  ["Profile", "/my/profile"],
];

const renderedLinks = () =>
  screen
    .getAllByRole("link")
    .filter(
      (link) =>
        link.getAttribute("href") !== "/auth/login" &&
        link.getAttribute("aria-label") !== "Elixer Focus logo",
    )
    .map((link) => [link.textContent?.trim(), link.getAttribute("href")]);

describe("default page navigation", () => {
  it("defines the required destinations in one ordered list", () => {
    expect(defaultLinks.map(({ label, to }) => [label, to])).toEqual(
      expectedLinks,
    );
  });

  it("uses the same ordered destinations on desktop and mobile", async () => {
    const desktop = render(
      <MemoryRouter>
        <SidebarLayoutProvider>
          <Sidebar />
        </SidebarLayoutProvider>
      </MemoryRouter>,
    );
    expect(
      screen.getByRole("navigation", { name: "Main navigation" }),
    ).toHaveClass(
      "default-sidebar",
      "fixed",
      "top-(--shell-viewport-edge-inset)",
      "bottom-(--shell-viewport-edge-inset)",
      "left-(--shell-viewport-edge-inset)",
      "w-(--default-sidebar-width)",
    );
    expect(screen.getByRole("list")).toHaveClass("overflow-y-auto");
    expect(renderedLinks()).toEqual(expectedLinks);
    desktop.unmount();

    useNavbarStore.getState().closeNavbar();
    render(
      <AuthProvider>
        <MemoryRouter>
          <>
            <HamburgerMenu />
            <MobileLinkContainer />
          </>
        </MemoryRouter>
      </AuthProvider>,
    );
    fireEvent.click(
      screen.getByRole("button", { name: "Toggle navigation menu" }),
    );
    expect(renderedLinks()).toEqual(expectedLinks);
    expect(screen.getByRole("link", { name: "Login" })).toHaveAttribute(
      "href",
      "/auth/login",
    );
    expect(screen.getByRole("link", { name: "Brain dump" })).toHaveAttribute(
      "href",
      "/my/brain-dump",
    );
  });

  it("places the brand link in the desktop sidebar", () => {
    render(
      <MemoryRouter>
        <SidebarLayoutProvider>
          <Sidebar />
        </SidebarLayoutProvider>
      </MemoryRouter>,
    );

    expect(screen.getByLabelText("Elixer Focus logo")).toHaveAttribute(
      "href",
      "/",
    );
  });

  it("keeps the brand link mounted while the sidebar collapses", () => {
    render(
      <MemoryRouter>
        <SidebarLayoutProvider>
          <Sidebar />
        </SidebarLayoutProvider>
      </MemoryRouter>,
    );

    fireEvent.click(screen.getByRole("button", { name: "Collapse sidebar" }));

    const logo = screen.getByLabelText("Elixer Focus logo");
    expect(logo).toBeInTheDocument();
    expect(logo.parentElement).toHaveClass(
      "transition-[max-width,opacity]",
      "duration-500",
      "group-data-[collapsed=true]/sidebar:opacity-0",
    );
    expect(logo.parentElement).toHaveAttribute("inert");
    expect(logo.parentElement?.parentElement).toHaveClass("justify-between");
    expect(logo.parentElement?.parentElement).not.toHaveClass(
      "group-data-[collapsed=true]/sidebar:justify-center",
    );
    expect(screen.getByRole("button", { name: "Expand sidebar" })).toHaveClass(
      "group-data-[collapsed=true]/sidebar:translate-x-0.5",
    );
  });
});

describe("settings sidebar presentation", () => {
  it("matches the main sidebar desktop surface", () => {
    render(
      <MemoryRouter initialEntries={["/settings/calendar"]}>
        <SettingsSidebar />
      </MemoryRouter>,
    );

    expect(
      screen.getByRole("navigation", { name: "Settings navigation" }),
    ).toHaveClass("sm:bg-base-100/80", "sm:backdrop-blur-md");
  });

  it("matches the main sidebar link spacing", () => {
    render(
      <MemoryRouter initialEntries={["/settings/calendar"]}>
        <SettingsSidebar />
      </MemoryRouter>,
    );

    const navigation = screen.getByRole("navigation", {
      name: "Settings navigation",
    });
    const calendarLink = within(navigation).getByRole("link", {
      name: "Calendar",
    });

    expect(within(navigation).getByRole("list")).toHaveClass(
      "flex",
      "flex-col",
      "gap-(--sidebar-link-stack-gap)",
    );
    expect(calendarLink).toHaveClass(
      "gap-(--sidebar-link-icon-gap)",
      "px-(--sidebar-link-padding-inline)",
      "py-(--sidebar-link-padding-block)",
    );
  });

  it("matches the main sidebar icon size", () => {
    render(
      <MemoryRouter initialEntries={["/settings/calendar"]}>
        <SettingsSidebar />
      </MemoryRouter>,
    );

    const calendarLink = within(
      screen.getByRole("navigation", { name: "Settings navigation" }),
    ).getByRole("link", { name: "Calendar" });
    expect(calendarLink.querySelector("svg")).toHaveClass(
      "size-(--sidebar-icon-size)",
      "shrink-0",
    );
  });
});
