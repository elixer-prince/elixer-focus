import { AuthProvider } from "@/features/auth/context/AuthContext";
import { useAuth } from "@/features/auth/hooks/useAuth";
import {
  AUTH_SESSION_INVALIDATED_EVENT,
  clearLegacyAccessToken,
} from "@/features/auth/services/auth-storage";
import {
  act,
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react";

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

const axiosError = (status?: number) =>
  Object.assign(new Error("request failed"), {
    isAxiosError: true,
    ...(status ? { response: { status } } : {}),
  });

const AuthState = () => {
  const { user, sessionStatus, storageWarning, login, logout } = useAuth();

  return (
    <div>
      <p>{user?.name ?? "Guest"}</p>
      <p data-testid="session-status">{sessionStatus}</p>
      <p data-testid="storage-warning">{storageWarning ? "warning" : "none"}</p>
      <button
        onClick={() =>
          void login("alex@example.com", "password").catch(() => {})
        }
      >
        Test login
      </button>
      <button onClick={() => void logout()}>Test logout</button>
    </div>
  );
};

describe("AuthProvider", () => {
  beforeEach(() => {
    localStorage.clear();
    vi.clearAllMocks();
    authMocks.currentUser.mockResolvedValue(testUser);
    authMocks.login.mockResolvedValue(testUser);
    authMocks.logout.mockResolvedValue("signed out");
  });

  afterEach(() => {
    cleanup();
    vi.restoreAllMocks();
    localStorage.clear();
    clearLegacyAccessToken();
  });

  it("restores a user from the browser session without blocking guest content", async () => {
    localStorage.setItem("ACCESS_TOKEN", "legacy-token");

    render(
      <AuthProvider>
        <AuthState />
      </AuthProvider>,
    );

    expect(screen.getByText("Guest")).toBeInTheDocument();
    expect(screen.getByTestId("session-status")).toHaveTextContent("checking");
    expect(await screen.findByText("Alex Focus")).toBeInTheDocument();
    expect(screen.getByTestId("session-status")).toHaveTextContent(
      "authenticated",
    );
    expect(authMocks.currentUser).toHaveBeenCalledTimes(1);
    expect(localStorage.getItem("ACCESS_TOKEN")).toBeNull();
  });

  it("returns to guest state when the current session is rejected", async () => {
    localStorage.setItem("ACCESS_TOKEN", "expired-token");
    authMocks.currentUser.mockRejectedValueOnce(axiosError(401));

    render(
      <AuthProvider>
        <AuthState />
      </AuthProvider>,
    );

    await waitFor(() =>
      expect(localStorage.getItem("ACCESS_TOKEN")).toBeNull(),
    );
    expect(screen.getByText("Guest")).toBeInTheDocument();
    expect(screen.getByTestId("session-status")).toHaveTextContent("guest");
  });

  it("retries session restore after a network failure when the browser comes online", async () => {
    let rejectCurrentUser: ((error: unknown) => void) | undefined;
    authMocks.currentUser.mockImplementationOnce(
      () =>
        new Promise((_, reject) => {
          rejectCurrentUser = reject;
        }),
    );

    render(
      <AuthProvider>
        <AuthState />
      </AuthProvider>,
    );

    await waitFor(() => expect(rejectCurrentUser).toBeTypeOf("function"));
    await act(async () => {
      rejectCurrentUser?.(axiosError());
      await Promise.resolve();
      await Promise.resolve();
    });
    expect(localStorage.getItem("ACCESS_TOKEN")).toBeNull();

    authMocks.currentUser.mockResolvedValueOnce(testUser);
    await act(async () => {
      fireEvent(window, new Event("online"));
    });

    expect(await screen.findByText("Alex Focus")).toBeInTheDocument();
    expect(authMocks.currentUser).toHaveBeenCalledTimes(2);
  });

  it("does not establish a session when login returns 401", async () => {
    authMocks.currentUser.mockRejectedValueOnce(axiosError());
    authMocks.login.mockRejectedValueOnce(axiosError(401));

    render(
      <AuthProvider>
        <AuthState />
      </AuthProvider>,
    );

    fireEvent.click(screen.getByRole("button", { name: "Test login" }));
    await waitFor(() => expect(authMocks.login).toHaveBeenCalledTimes(1));
    expect(screen.getByText("Guest")).toBeInTheDocument();
    expect(localStorage.getItem("ACCESS_TOKEN")).toBeNull();
  });

  it("does not store a bearer token when login succeeds", async () => {
    vi.spyOn(Storage.prototype, "setItem").mockImplementation(() => {
      throw new DOMException("Storage is unavailable", "SecurityError");
    });

    render(
      <AuthProvider>
        <AuthState />
      </AuthProvider>,
    );

    fireEvent.click(screen.getByRole("button", { name: "Test login" }));

    await waitFor(() => expect(authMocks.login).toHaveBeenCalledTimes(1));
    expect(localStorage.getItem("ACCESS_TOKEN")).toBeNull();
    expect(screen.getByTestId("storage-warning")).toHaveTextContent("none");
  });

  it("keeps the user signed in after logout fails and allows retry", async () => {
    authMocks.logout.mockRejectedValueOnce(axiosError());

    render(
      <AuthProvider>
        <AuthState />
      </AuthProvider>,
    );

    expect(await screen.findByText("Alex Focus")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Test logout" }));

    await waitFor(() => expect(authMocks.logout).toHaveBeenCalledTimes(1));
    expect(screen.getByText("Alex Focus")).toBeInTheDocument();
    expect(screen.getByTestId("session-status")).toHaveTextContent(
      "authenticated",
    );
    expect(localStorage.getItem("ACCESS_TOKEN")).toBeNull();

    fireEvent.click(screen.getByRole("button", { name: "Test logout" }));
    await waitFor(() =>
      expect(screen.getByTestId("session-status")).toHaveTextContent("guest"),
    );
    expect(authMocks.logout).toHaveBeenCalledTimes(2);
  });

  it("clears auth state when the server invalidates the session", async () => {
    render(
      <AuthProvider>
        <AuthState />
      </AuthProvider>,
    );

    expect(await screen.findByText("Alex Focus")).toBeInTheDocument();
    fireEvent(window, new Event(AUTH_SESSION_INVALIDATED_EVENT));

    expect(screen.getByText("Guest")).toBeInTheDocument();
  });
});
