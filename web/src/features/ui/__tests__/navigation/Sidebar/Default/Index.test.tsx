import Sidebar from "@/features/ui/navigation/Sidebar/Default/components/Index";
import { render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router";

describe("Default Sidebar", () => {
  const links = [
    { path: "/", label: "Home" },
    { path: "/my/tasks", label: "Tasks" },
    { path: "/my/profile", label: "Profile" },
    // { path: "/journal", label: "Journal" },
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
