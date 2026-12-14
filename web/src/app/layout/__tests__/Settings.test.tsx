import { render, screen } from "@testing-library/react";
import CountdownProvider from "@/app/providers/Countdown";
import SettingsLayout from "@/app/layout/Settings";
import { createMemoryRouter, RouterProvider } from "react-router";

const mocks = vi.hoisted(() => ({
  clearIntervalIfItExistsMock: vi.fn(),
  timerIntervalRef: { current: 123 as number | null },
}));

vi.mock("@/utils/interval", () => ({
  clearIntervalIfItExists: mocks.clearIntervalIfItExistsMock,
}));

const renderSettings = () => {
  const router = createMemoryRouter(
    [
      {
        path: "/settings",
        element: <SettingsLayout />,
        children: [
          {
            index: true,
            element: <div data-testid="settings-page">Timer Settings</div>,
          },
        ],
      },
    ],
    { initialEntries: ["/settings"] },
  );

  render(
    <CountdownProvider>
      <RouterProvider router={router} />
    </CountdownProvider>,
  );
};

describe("SettingsLayout", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.timerIntervalRef.current = 123;
    window.scrollTo = vi.fn();
  });

  it("should render the outlet content", () => {
    renderSettings();

    expect(screen.getByTestId("settings-page")).toBeInTheDocument();
    expect(screen.getByText("Timer Settings")).toBeInTheDocument();
  });

  it("should render the Modal component for timer end notifications", () => {
    renderSettings();

    // The Modal dialog should be present in the DOM
    expect(document.querySelector("dialog.modal")).toBeInTheDocument();
  });

  it("should render the outlet content alongside the Modal", () => {
    renderSettings();

    expect(screen.getByText("Timer Settings")).toBeInTheDocument();
    expect(document.querySelector("dialog.modal")).toBeInTheDocument();
  });

  it("should render the Sidebar component", () => {
    renderSettings();

    // Sidebar should be present (it renders a nav element)
    expect(document.querySelector("nav")).toBeInTheDocument();
  });

  it("uses the shared desktop width for the settings sidebar and content", () => {
    renderSettings();

    expect(
      screen.getByRole("navigation", { name: "Settings navigation" }),
    ).toHaveClass("sm:w-(--sidebar-width)");
    expect(screen.getByRole("main")).toHaveClass("sm:ml-(--sidebar-width)");
  });
});
