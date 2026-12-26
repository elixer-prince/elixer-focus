import { fireEvent, render, screen, within } from "@testing-library/react";
import { MemoryRouter } from "react-router";
import Sidebar from "@/features/ui/navigation/Sidebar/Default/components/Index";
import { defaultLinkSections } from "@/features/ui/navigation/Sidebar/Default/constants/links";
import SidebarLayoutProvider from "@/app/layout/SidebarLayoutProvider";

const expectedSections = [
  {
    label: "Social",
    links: [
      ["Home", "/"],
      ["Live", "/live"],
    ],
  },
  {
    label: "Focus",
    links: [["Timer", "/my/timer"]],
  },
  {
    label: "Personal",
    links: [
      ["Journal", "/my/journal"],
      ["Brain dump", "/my/brain-dump"],
      ["Calendar", "/my/calendar"],
      ["Profile", "/my/profile"],
    ],
  },
];

const expectedLinks = [
  ...expectedSections.flatMap(({ links }) => links),
  ["Settings", "/settings/timer"],
];

const renderedLinks = (navigation: HTMLElement) =>
  within(navigation)
    .getAllByRole("link")
    .filter((link) => link.textContent?.trim() !== "Elixer Focus")
    .filter((link) => link.getAttribute("href") !== "/auth/login")
    .map((link) => [link.textContent?.trim(), link.getAttribute("href")]);

const renderedSections = (navigation: HTMLElement) =>
  within(navigation)
    .getAllByRole("heading", { level: 2 })
    .map((heading) => {
      const section = heading.parentElement;

      return {
        label: heading.textContent?.trim() ?? "",
        links: section
          ? within(section)
              .getAllByRole("link")
              .map((link) => [
                link.textContent?.trim(),
                link.getAttribute("href"),
              ])
          : [],
      };
    });

const expectDeferredLinksAbsent = (navigation: HTMLElement) => {
  expect(
    within(navigation).queryByRole("link", { name: "Friends" }),
  ).toBeNull();
  expect(within(navigation).queryByRole("link", { name: "Chat" })).toBeNull();
};

describe("default page navigation", () => {
  it("defines the required destinations under the agreed section headings", () => {
    expect(
      defaultLinkSections.map(({ label, links }) => ({
        label,
        links: links.map(({ label, to }) => [label, to]),
      })),
    ).toEqual(expectedSections);
  });

  it("hides headings in the collapsed sidebar and shows grouped destinations when expanded", () => {
    render(
      <MemoryRouter>
        <SidebarLayoutProvider>
          <Sidebar />
        </SidebarLayoutProvider>
      </MemoryRouter>,
    );
    const navigation = screen.getByRole("navigation", {
      name: "Main navigation",
    });

    expect(navigation).toHaveAttribute("data-expanded", "false");
    expect(within(navigation).queryByRole("heading")).toBeNull();
    expect(renderedLinks(navigation)).toEqual(expectedLinks);
    expectDeferredLinksAbsent(navigation);

    fireEvent.mouseEnter(navigation);

    expect(navigation).toHaveAttribute("data-expanded", "true");
    expect(renderedSections(navigation)).toEqual(expectedSections);
    expectDeferredLinksAbsent(navigation);
  });
});
