import { render, screen, fireEvent } from "@testing-library/react";

vi.mock("react-router", async (importOriginal) => {
  const actual = await importOriginal<typeof import("react-router")>();
  const navigate = vi.fn();
  (
    globalThis as unknown as { __capturedNavigate?: ReturnType<typeof vi.fn> }
  ).__capturedNavigate = navigate;
  return {
    ...actual,
    useNavigate: () => navigate,
    useLocation: () => ({
      pathname: "/my/journal",
      search: "",
      hash: "",
      state: null,
      key: "abc",
    }),
  };
});

import SettingsLink from "@/features/ui/navigation/Navbar/components/SettingsLink";

type MockNavigate = ReturnType<typeof vi.fn>;

const getNavigate = () =>
  (globalThis as unknown as { __capturedNavigate?: MockNavigate })
    .__capturedNavigate as MockNavigate;

describe("SettingsLink", () => {
  beforeEach(() => {
    getNavigate().mockClear();
  });

  it("navigates to /settings/timer with background location state", () => {
    render(<SettingsLink />);

    fireEvent.click(screen.getByRole("button", { name: /Settings/i }));

    expect(getNavigate()).toHaveBeenCalledWith("/settings/timer", {
      state: {
        backgroundLocation: "/my/journal",
        settingsModalDepth: 1,
      },
    });
  });
});
