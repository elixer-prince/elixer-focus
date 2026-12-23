import { render, screen } from "@testing-library/react";
import { createMemoryRouter, RouterProvider } from "react-router";
import SettingsDialogShell from "@/features/settings/presentation/SettingsDialogShell";

vi.mock("@/app/layout/Settings", () => ({
  default: () => <div data-testid="settings-layout">Settings Layout</div>,
}));

vi.mock("@/features/settings/presentation/SettingsDialog", () => ({
  default: () => (
    <div data-testid="settings-dialog" aria-label="Settings">
      Settings Dialog
    </div>
  ),
}));

const makeRouter = (pathname: string, state?: Record<string, unknown>) =>
  createMemoryRouter(
    [
      {
        path: "/settings/timer",
        element: <SettingsDialogShell />,
      },
    ],
    { initialEntries: [{ pathname, state }] },
  );

describe("SettingsDialogShell", () => {
  it("renders SettingsLayout for direct visits without background state", () => {
    const router = makeRouter("/settings/timer");

    render(<RouterProvider router={router} />);

    expect(screen.getByTestId("settings-layout")).toBeInTheDocument();
    expect(screen.queryByTestId("settings-dialog")).not.toBeInTheDocument();
  });

  it("renders SettingsDialog for modal visits with background state", () => {
    const router = makeRouter("/settings/timer", {
      backgroundLocation: "/",
      settingsModalDepth: 1,
    });

    render(<RouterProvider router={router} />);

    expect(screen.getByTestId("settings-dialog")).toBeInTheDocument();
    expect(screen.getByLabelText("Settings")).toBeInTheDocument();
    expect(screen.queryByTestId("settings-layout")).not.toBeInTheDocument();
  });
});
