import { fireEvent, render, screen, within } from "@testing-library/react";
import { MemoryRouter } from "react-router";
import Sidebar from "@/features/ui/navigation/Sidebar/Default/components/Index";
import HamburgerMenu from "@/features/ui/navigation/Navbar/components/HamburgerMenu";
import MobileLinkContainer from "@/features/ui/navigation/Navbar/components/MobileLinkContainer";
import { defaultLinks } from "@/features/ui/navigation/Sidebar/Default/constants/links";
import { useNavbarStore } from "@/features/ui/navigation/Navbar/stores/navbar-store";
import { AuthProvider } from "@/features/auth/context/AuthContext";
import SidebarLayoutProvider from "@/app/layout/SidebarLayoutProvider";

const expectedLinks = [
  ["Timer", "/my/timer"],
  ["Feed", "/"],
  ["Live", "/live"],
  ["Journal", "/my/journal"],
  ["Brain dump", "/my/brain-dump"],
  ["Calendar", "/my/calendar"],
  ["Profile", "/my/profile"],
];

const renderedLinks = (navigation: HTMLElement) =>
  within(navigation)
    .getAllByRole("link")
    .filter((link) => link.textContent?.trim() !== "Elixer Focus")
    .filter((link) => link.getAttribute("href") !== "/auth/login")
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
      renderedLinks(
        screen.getByRole("navigation", { name: "Main navigation" }),
      ),
    ).toEqual(expectedLinks);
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
    expect(
      renderedLinks(
        screen.getByRole("navigation", { name: /mobile navigation/i }),
      ),
    ).toEqual(expectedLinks);
    expect(screen.getByRole("link", { name: "Login" })).toHaveAttribute(
      "href",
      "/auth/login",
    );
    expect(screen.getByRole("link", { name: "Brain dump" })).toHaveAttribute(
      "href",
      "/my/brain-dump",
    );
  });
});
