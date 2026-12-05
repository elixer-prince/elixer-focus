import Navbar from "@/features/ui/navigation/Navbar/components/Index";
import {
  AuthContext,
  type AuthContextValue,
} from "@/features/auth/context/auth-context";
import { render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router";

const guestAuthValue: AuthContextValue = {
  user: null,
  sessionStatus: "guest",
  storageWarning: false,
  dismissStorageWarning: vi.fn(),
  login: vi.fn(),
  signup: vi.fn(),
  resendVerification: vi.fn(),
  requestPasswordReset: vi.fn(),
  resetPassword: vi.fn(),
  logout: vi.fn(),
};

const NavbarMock = ({
  authValue = guestAuthValue,
}: {
  authValue?: AuthContextValue;
}) => {
  return (
    <AuthContext.Provider value={authValue}>
      <MemoryRouter initialEntries={["/"]}>
        <Navbar />
      </MemoryRouter>
    </AuthContext.Provider>
  );
};

// Tests

describe("Navbar", () => {
  it("should render a navigation element", () => {
    render(<NavbarMock />);

    expect(document.querySelector("nav")).toBeInTheDocument();
  });

  it("should render the nav logo", () => {
    render(<NavbarMock />);

    expect(screen.getByLabelText(/elixer focus logo/i)).toBeInTheDocument();
  });

  it("should render the current time", () => {
    render(<NavbarMock />);

    expect(
      screen.getByRole("article", { name: /current time/i }),
    ).toBeInTheDocument();
  });

  it("should render the hamburger menu", () => {
    render(<NavbarMock />);

    expect(
      screen.getByLabelText(/toggle navigation menu/i),
    ).toBeInTheDocument();
  });

  it("shows the login action to guests", () => {
    render(<NavbarMock />);

    expect(screen.getByRole("link", { name: "Login" })).toHaveAttribute(
      "href",
      "/auth/login",
    );
  });

  it("shows the display name and sign out action for signed in users", () => {
    const authValue = {
      ...guestAuthValue,
      user: {
        id: 8,
        name: "Alex Focus",
        email: "alex@example.com",
        email_verified_at: "2026-11-29T00:00:00.000Z",
      },
    };
    render(<NavbarMock authValue={authValue} />);

    expect(screen.getAllByText("Alex Focus")).toHaveLength(2);
    expect(screen.getAllByRole("button", { name: "Sign out" })).toHaveLength(1);
  });
});
