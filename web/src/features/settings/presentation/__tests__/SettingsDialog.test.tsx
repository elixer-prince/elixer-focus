import { render, screen } from "@testing-library/react";
import { createMemoryRouter, RouterProvider } from "react-router";
import SettingsDialog from "@/features/settings/presentation/SettingsDialog";

const dialogRouter = createMemoryRouter(
  [
    {
      path: "/settings",
      element: <SettingsDialog backgroundLocation="/" settingsModalDepth={1} />,
      children: [
        {
          path: "timer",
          element: (
            <section data-testid="timer-settings-content">
              <h1>Timer Settings</h1>
            </section>
          ),
        },
      ],
    },
  ],
  {
    initialEntries: [
      {
        pathname: "/settings/timer",
        state: {
          backgroundLocation: "/",
          settingsModalDepth: 1,
        },
      },
    ],
  },
);

describe("SettingsDialog", () => {
  it("renders settings navigation with all four destinations", () => {
    render(<RouterProvider router={dialogRouter} />);

    expect(
      screen.getByRole("button", { name: /Calendar/i }),
    ).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /Timer/i })).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: /Time Format/i }),
    ).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /Themes/i })).toBeInTheDocument();
  });

  it("has accessible name Settings", () => {
    render(<RouterProvider router={dialogRouter} />);

    expect(screen.getByLabelText("Settings")).toBeInTheDocument();
  });

  it("uses a wide desktop surface for settings cards", () => {
    render(<RouterProvider router={dialogRouter} />);

    const modalBox = screen
      .getByRole("heading", { name: "Settings" })
      .closest(".modal-box");

    expect(modalBox).toHaveClass("sm:max-w-6xl");
  });

  it("keeps settings navigation outside the scrolling content pane", () => {
    render(<RouterProvider router={dialogRouter} />);

    const modalBox = screen
      .getByRole("heading", { name: "Settings" })
      .closest(".modal-box");
    const contentPane = screen.getByTestId(
      "timer-settings-content",
    ).parentElement;

    expect(modalBox).toHaveClass("sm:h-[90vh]", "sm:overflow-hidden");
    expect(contentPane).toHaveClass("sm:h-full", "overflow-y-auto");
  });

  it("renders the active settings page content through Outlet", () => {
    render(<RouterProvider router={dialogRouter} />);

    expect(screen.getByTestId("timer-settings-content")).toBeInTheDocument();
    expect(screen.getByText("Timer Settings")).toBeInTheDocument();
  });
});
