import MobileLink from "@/features/ui/navigation/Sidebar/Settings/components/MobileLink";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter, Route, Routes, useLocation } from "react-router";

const CurrentPath = () => {
  const location = useLocation();
  return <span data-testid="current-path">{location.pathname}</span>;
};

const closeNavigationMock = vi.fn();

vi.mock(
  "@/features/ui/navigation/Sidebar/Settings/stores/settings-mobile-navigation-store",
  () => ({
    useCloseSettingsMobileNavigation: () => closeNavigationMock,
  }),
);

beforeEach(() => {
  vi.clearAllMocks();
});

describe("MobileLink", () => {
  it("renders a link element", () => {
    render(
      <MemoryRouter initialEntries={["/"]}>
        <MobileLink to="/pathname">Path Name</MobileLink>
      </MemoryRouter>,
    );

    expect(screen.getByRole("link")).toBeInTheDocument();
  });

  it("navigates to the specified path when clicked", async () => {
    render(
      <MemoryRouter initialEntries={["/"]}>
        <MobileLink to="/pathname">Path Name</MobileLink>
        <Routes>
          <Route path="*" element={<CurrentPath />} />
        </Routes>
      </MemoryRouter>,
    );

    await userEvent.click(screen.getByRole("link"));

    expect(screen.getByTestId("current-path")).toHaveTextContent("/pathname");
  });

  it("closes the settings drawer when clicked", async () => {
    render(
      <MemoryRouter initialEntries={["/"]}>
        <MobileLink to="/pathname">Path Name</MobileLink>
      </MemoryRouter>,
    );

    await userEvent.click(screen.getByRole("link"));

    expect(closeNavigationMock).toHaveBeenCalled();
  });
});
