import AuthLayout from "@/app/layout/Auth";
import ForgotPasswordRoute from "@/app/routes/auth/ForgotPassword";
import LoginRoute from "@/app/routes/auth/Login";
import ResetPasswordRoute from "@/app/routes/auth/ResetPassword";
import SignUpRoute from "@/app/routes/auth/SignUp";
import VerifyEmailRoute from "@/app/routes/auth/VerifyEmail";
import { AuthProvider } from "@/features/auth/context/AuthContext";
import {
  ACCESS_TOKEN_KEY,
  clearAccessToken,
} from "@/features/auth/services/auth-storage";
import {
  act,
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react";
import { createMemoryRouter, RouterProvider, useLocation } from "react-router";

const authMocks = vi.hoisted(() => ({
  currentUser: vi.fn(),
  login: vi.fn(),
  logout: vi.fn(),
  register: vi.fn(),
  resendVerification: vi.fn(),
  requestPasswordReset: vi.fn(),
  resetPassword: vi.fn(),
}));

vi.mock("@/features/auth/services/auth-api", () => ({
  authApi: authMocks,
}));

const testUser = {
  id: 8,
  name: "Alex Focus",
  email: "alex@example.com",
  email_verified_at: "2026-11-29T00:00:00.000Z",
};

const LocationProbe = () => {
  const location = useLocation();
  return (
    <output data-testid="current-location">
      {location.pathname}
      {location.search}
    </output>
  );
};

const TestLayout = () => (
  <>
    <LocationProbe />
    <AuthLayout />
  </>
);

const renderAt = (
  initialEntry: string | { pathname: string; state?: unknown },
) => {
  const router = createMemoryRouter(
    [
      {
        path: "/auth",
        element: <TestLayout />,
        children: [
          { path: "login", element: <LoginRoute /> },
          { path: "signup", element: <SignUpRoute /> },
          { path: "verify-email", element: <VerifyEmailRoute /> },
          { path: "forgot-password", element: <ForgotPasswordRoute /> },
          { path: "reset-password", element: <ResetPasswordRoute /> },
        ],
      },
      { path: "/my/calendar", element: <p>Public calendar page</p> },
      { path: "/", element: <p>Public home page</p> },
    ],
    { initialEntries: [initialEntry] },
  );

  render(
    <AuthProvider>
      <RouterProvider router={router} />
    </AuthProvider>,
  );
  return router;
};

const fillLogin = () => {
  fireEvent.change(screen.getByLabelText("Email address"), {
    target: { value: "alex@example.com" },
  });
  fireEvent.change(screen.getByLabelText("Password"), {
    target: { value: "current-password" },
  });
  fireEvent.click(screen.getByRole("button", { name: "Sign in" }));
};

describe("web auth routes", () => {
  beforeEach(() => {
    localStorage.clear();
    clearAccessToken();
    vi.clearAllMocks();
    authMocks.currentUser.mockRejectedValue(
      Object.assign(new Error("unauthorized"), {
        isAxiosError: true,
        response: { status: 401 },
      }),
    );
    authMocks.login.mockResolvedValue({
      token: "issued-token",
      expires_at: "2026-12-29T00:00:00.000Z",
      user: testUser,
    });
    authMocks.register.mockResolvedValue(null);
    authMocks.resendVerification.mockResolvedValue("generic response");
    authMocks.requestPasswordReset.mockResolvedValue("generic response");
    authMocks.resetPassword.mockResolvedValue("password updated");
  });

  afterEach(() => {
    localStorage.clear();
    clearAccessToken();
  });

  it("keeps signup public, validates password length, and opens the verification status page", async () => {
    renderAt("/auth/signup");

    fireEvent.change(screen.getByLabelText("Name"), {
      target: { value: "Alex Focus" },
    });
    fireEvent.change(screen.getByLabelText("Email address"), {
      target: { value: "Alex@Example.com" },
    });
    fireEvent.change(screen.getByLabelText("Password"), {
      target: { value: "short" },
    });
    fireEvent.change(screen.getByLabelText("Confirm password"), {
      target: { value: "short" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Create account" }));

    expect(screen.getByText("Use 12 to 128 characters.")).toBeInTheDocument();
    expect(authMocks.register).not.toHaveBeenCalled();

    fireEvent.change(screen.getByLabelText("Password"), {
      target: { value: "FocusPassword1" },
    });
    fireEvent.change(screen.getByLabelText("Confirm password"), {
      target: { value: "FocusPassword1" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Create account" }));

    expect(
      await screen.findByRole("heading", { name: "Verify your email" }),
    ).toBeInTheDocument();
    expect(screen.getByLabelText("Email address")).toHaveValue(
      "alex@example.com",
    );
    expect(authMocks.register).toHaveBeenCalledTimes(1);
  }, 10000);

  it("shows one generic message for an invalid verification redirect and removes its query", async () => {
    renderAt("/auth/login?verification=failed");

    expect(
      await screen.findByText(/verification link could not be confirmed/i),
    ).toBeInTheDocument();
    await waitFor(() =>
      expect(screen.getByTestId("current-location")).toHaveTextContent(
        "/auth/login",
      ),
    );
    expect(screen.queryByText(/invalid or expired/i)).not.toBeInTheDocument();
  });

  it("shows an inline login error without setting a bearer token", async () => {
    authMocks.login.mockRejectedValueOnce(
      Object.assign(new Error("unauthorized"), {
        isAxiosError: true,
        response: { status: 401 },
      }),
    );
    renderAt("/auth/login");

    fillLogin();

    expect(await screen.findByRole("alert")).toHaveTextContent(
      "Email or password is incorrect.",
    );
    expect(localStorage.getItem(ACCESS_TOKEN_KEY)).toBeNull();
  });

  it("shows an unavailable message when hosted auth returns 503", async () => {
    authMocks.login.mockRejectedValueOnce(
      Object.assign(new Error("unavailable"), {
        isAxiosError: true,
        response: {
          status: 503,
          data: {
            success: false,
            message: "Authentication is temporarily unavailable.",
          },
        },
      }),
    );
    renderAt("/auth/login");

    fillLogin();

    expect(await screen.findByRole("alert")).toHaveTextContent(
      "Account services are temporarily unavailable. Please try again later.",
    );
  });

  it("offers verification resend after the API identifies an unverified login", async () => {
    authMocks.login.mockRejectedValueOnce(
      Object.assign(new Error("unverified"), {
        isAxiosError: true,
        response: { status: 403 },
      }),
    );
    renderAt("/auth/login");

    fillLogin();
    fireEvent.click(
      await screen.findByRole("button", {
        name: "Send a new verification link",
      }),
    );

    expect(
      await screen.findByText(/if an account needs verification/i),
    ).toBeInTheDocument();
    expect(authMocks.resendVerification).toHaveBeenCalledWith(
      "alex@example.com",
    );
  });

  it("returns a successful login to its internal origin page", async () => {
    renderAt({
      pathname: "/auth/login",
      state: { from: { pathname: "/my/calendar" } },
    });

    fillLogin();

    expect(await screen.findByText("Public calendar page")).toBeInTheDocument();
    expect(localStorage.getItem(ACCESS_TOKEN_KEY)).toBe("issued-token");
  });

  it("preserves the original page through signup and back to sign in", async () => {
    renderAt({
      pathname: "/auth/login",
      state: { from: { pathname: "/my/calendar" } },
    });

    fireEvent.click(screen.getByRole("link", { name: "Create an account" }));
    fireEvent.change(screen.getByLabelText("Name"), {
      target: { value: "Alex Focus" },
    });
    fireEvent.change(screen.getByLabelText("Email address"), {
      target: { value: "alex@example.com" },
    });
    fireEvent.change(screen.getByLabelText("Password"), {
      target: { value: "FocusPassword1" },
    });
    fireEvent.change(screen.getByLabelText("Confirm password"), {
      target: { value: "FocusPassword1" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Create account" }));
    await screen.findByRole("heading", { name: "Verify your email" });
    fireEvent.click(screen.getByRole("link", { name: "Sign in" }));

    fillLogin();

    expect(await screen.findByText("Public calendar page")).toBeInTheDocument();
  }, 15000);

  it("requests password recovery without losing the entered address on failure", async () => {
    authMocks.requestPasswordReset
      .mockRejectedValueOnce(
        Object.assign(new Error("offline"), { isAxiosError: true }),
      )
      .mockResolvedValueOnce("generic response");
    renderAt("/auth/forgot-password");
    const email = screen.getByLabelText("Email address");

    fireEvent.change(email, { target: { value: "alex@example.com" } });
    fireEvent.click(screen.getByRole("button", { name: "Send reset link" }));

    expect(await screen.findByRole("alert")).toHaveTextContent(
      "We could not request a reset link",
    );
    expect(email).toHaveValue("alex@example.com");
    fireEvent.click(screen.getByRole("button", { name: "Try again" }));
    expect(
      await screen.findByText(
        "If the address is eligible, a password reset link will be sent.",
      ),
    ).toBeInTheDocument();
  });

  it("keeps guest pages available while the auth API is unavailable", async () => {
    authMocks.currentUser.mockRejectedValueOnce(
      Object.assign(new Error("unavailable"), {
        isAxiosError: true,
        response: { status: 503 },
      }),
    );

    renderAt("/");

    expect(screen.getByText("Public home page")).toBeInTheDocument();
    await act(async () => {
      await Promise.resolve();
      await Promise.resolve();
    });
  });

  it("removes reset tokens from the URL and sends the in-memory token only in the reset request", async () => {
    renderAt(
      "/auth/reset-password?email=alex%40example.com&token=one-time-token",
    );

    expect(await screen.findByText("alex@example.com")).toBeInTheDocument();
    await waitFor(() =>
      expect(screen.getByTestId("current-location")).toHaveTextContent(
        "/auth/reset-password",
      ),
    );
    expect(screen.queryByText("one-time-token")).not.toBeInTheDocument();

    fireEvent.change(screen.getByLabelText("New password"), {
      target: { value: "NewFocusPassword1" },
    });
    fireEvent.change(screen.getByLabelText("Confirm new password"), {
      target: { value: "NewFocusPassword1" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Save new password" }));

    expect(
      await screen.findByRole("heading", { name: "Welcome back" }),
    ).toBeInTheDocument();
    expect(
      screen.getByText(
        "Your password has been updated. Sign in with your new password.",
      ),
    ).toBeInTheDocument();
    expect(authMocks.resetPassword).toHaveBeenCalledWith({
      email: "alex@example.com",
      token: "one-time-token",
      password: "NewFocusPassword1",
      password_confirmation: "NewFocusPassword1",
    });
  });
});
