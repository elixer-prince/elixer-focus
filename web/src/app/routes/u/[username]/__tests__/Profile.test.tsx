import NotFoundRoute from "@/app/routes/404";
import OtherUserProfileRoute from "@/app/routes/u/[username]/Profile";
import {
  AuthContext,
  type AuthContextValue,
  type AuthSessionStatus,
} from "@/features/auth/context/auth-context";
import type { AuthUser } from "@/features/auth/types";
import { getAuthReturnTo } from "@/features/auth/utils/auth-navigation";
import { render, screen } from "@testing-library/react";
import { MemoryRouter, Route, Routes, useLocation } from "react-router";

const signedInUser: AuthUser = {
  id: 1,
  name: "Viewer",
  email: "viewer@example.com",
  email_verified_at: null,
};

const createAuthValue = (
  sessionStatus: AuthSessionStatus,
): AuthContextValue => ({
  user: sessionStatus === "authenticated" ? signedInUser : null,
  sessionStatus,
  storageWarning: false,
  dismissStorageWarning: vi.fn(),
  login: vi.fn(async () => undefined),
  signup: vi.fn(async () => undefined),
  resendVerification: vi.fn(async () => ""),
  requestPasswordReset: vi.fn(async () => ""),
  resetPassword: vi.fn(async () => ""),
  logout: vi.fn(async () => undefined),
});

const LoginLocation = () => {
  const location = useLocation();

  return (
    <div>
      <p data-testid="login-path">{location.pathname}</p>
      <p data-testid="return-path">{getAuthReturnTo(location.state)}</p>
    </div>
  );
};

const renderProfile = (
  path: string,
  sessionStatus: AuthSessionStatus = "authenticated",
) =>
  render(
    <AuthContext.Provider value={createAuthValue(sessionStatus)}>
      <MemoryRouter initialEntries={[path]}>
        <Routes>
          <Route
            path="/u/:username/profile"
            element={<OtherUserProfileRoute />}
          />
          <Route path="/auth/login" element={<LoginLocation />} />
          <Route path="*" element={<NotFoundRoute />} />
        </Routes>
      </MemoryRouter>
    </AuthContext.Provider>,
  );

describe("other user profile route", () => {
  it("shows catalog identity and presence without personal activity", () => {
    renderProfile("/u/ALICE/profile");

    const profile = screen.getByRole("article", { name: "Alice" });
    expect(screen.getByRole("heading", { name: "Profile" })).toBeVisible();
    expect(screen.getByRole("heading", { name: "Alice" })).toBeVisible();
    expect(
      screen.getByRole("img", { name: "Alice's profile picture" }),
    ).toBeVisible();
    expect(screen.getByText("Focusing")).toBeVisible();
    expect(
      screen.getByText(
        "I like turning ambitious ideas into small, focused steps.",
      ),
    ).toBeVisible();
    expect(profile).not.toHaveTextContent(/session|task|theme|activity/i);
  });

  it("waits for the auth check before deciding whether to redirect", () => {
    renderProfile("/u/alice/profile", "checking");

    expect(screen.getByRole("status")).toHaveTextContent(
      "Checking your sign in…",
    );
    expect(screen.queryByTestId("login-path")).not.toBeInTheDocument();
  });

  it("sends signed out visitors to login with the profile return path", () => {
    renderProfile("/u/alice/profile?tab=about#bio", "guest");

    expect(screen.getByTestId("login-path")).toHaveTextContent("/auth/login");
    expect(screen.getByTestId("return-path")).toHaveTextContent(
      "/u/alice/profile?tab=about#bio",
    );
  });

  it("uses the existing not found page for unknown usernames", () => {
    renderProfile("/u/not-a-demo-profile/profile");

    expect(screen.getByText("Error 404: Not Found")).toBeVisible();
    expect(screen.queryByRole("article")).not.toBeInTheDocument();
  });
});
