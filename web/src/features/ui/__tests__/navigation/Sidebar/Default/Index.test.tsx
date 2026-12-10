import Sidebar from "@/features/ui/navigation/Sidebar/Default/components/Index";
import { render, screen } from "@testing-library/react";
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
        <Sidebar />
      </MemoryRouter>,
    );

    const sidebar = screen.getByRole("navigation");

    expect(sidebar).toBeInTheDocument();
  });

  it("should display the correct links", () => {
    render(
      <MemoryRouter initialEntries={["/"]}>
        <Sidebar />
      </MemoryRouter>,
    );

    links.forEach(({ label, path }) => {
      const linkElement = screen.getByRole("link", { name: label });
      expect(linkElement).toBeInTheDocument();
      expect(linkElement).toHaveAttribute("href", path);
    });
  });
});
