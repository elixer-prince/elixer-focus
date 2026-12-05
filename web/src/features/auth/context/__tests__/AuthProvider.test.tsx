import { AuthProvider } from "@/features/auth/context/AuthContext";
import { useAuth } from "@/features/auth/hooks/useAuth";
import {
  ACCESS_TOKEN_KEY,
  AUTH_SESSION_INVALIDATED_EVENT,
  clearAccessToken,
  getAccessToken,
} from "@/features/auth/services/auth-storage";
import {
  act,
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react";
import userEvent from "@testing-library/user-event";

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
    authMocks.login.mockResolvedValue({
      token: "issued-token",
      expires_at: "2026-12-29T00:00:00.000Z",
      user: testUser,
    });
    authMocks.logout.mockResolvedValue("signed out");
  });

  afterEach(() => {
    cleanup();
    vi.restoreAllMocks();
    localStorage.clear();
    clearAccessToken();
  });

  it("restores a user from a stored bearer token without blocking guest content", async () => {
    localStorage.setItem(ACCESS_TOKEN_KEY, "stored-token");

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
    expect(localStorage.getItem(ACCESS_TOKEN_KEY)).toBe("stored-token");
  });

  it("returns to guest state when the current session is rejected", async () => {
    localStorage.setItem(ACCESS_TOKEN_KEY, "expired-token");
    authMocks.currentUser.mockRejectedValueOnce(axiosError(401));

    render(
      <AuthProvider>
        <AuthState />
      </AuthProvider>,
    );

    await waitFor(() =>
      expect(localStorage.getItem(ACCESS_TOKEN_KEY)).toBeNull(),
    );
    expect(screen.getByText("Guest")).toBeInTheDocument();
    expect(screen.getByTestId("session-status")).toHaveTextContent("guest");
  });

  it("retries session restore after a network failure when the browser comes online", async () => {
    localStorage.setItem(ACCESS_TOKEN_KEY, "stored-token");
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
    expect(localStorage.getItem(ACCESS_TOKEN_KEY)).toBe("stored-token");

    authMocks.currentUser.mockResolvedValueOnce(testUser);
    await act(async () => {
      fireEvent(window, new Event("online"));
    });

    expect(await screen.findByText("Alex Focus")).toBeInTheDocument();
    expect(authMocks.currentUser).toHaveBeenCalledTimes(2);
  });

  it("retries session restore with backoff after a 5xx server error", async () => {
    localStorage.setItem(ACCESS_TOKEN_KEY, "stored-token");
    authMocks.currentUser
      .mockRejectedValueOnce(axiosError(500))
      .mockResolvedValueOnce(testUser);

    render(
      <AuthProvider>
        <AuthState />
      </AuthProvider>,
    );

    await waitFor(
      () =>
        expect(screen.getByTestId("session-status")).toHaveTextContent(
          "authenticated",
        ),
      { timeout: 5000 },
    );
    expect(await screen.findByText("Alex Focus")).toBeInTheDocument();
    expect(localStorage.getItem(ACCESS_TOKEN_KEY)).toBe("stored-token");
    expect(authMocks.currentUser).toHaveBeenCalledTimes(2);
  });

  it("arms an online retry when 5xx retries are exhausted", async () => {
    localStorage.setItem(ACCESS_TOKEN_KEY, "stored-token");
    authMocks.currentUser.mockRejectedValue(axiosError(503));

    render(
      <AuthProvider>
        <AuthState />
      </AuthProvider>,
    );

    await waitFor(
      () => expect(authMocks.currentUser).toHaveBeenCalledTimes(3),
      { timeout: 15000 },
    );
    expect(screen.getByTestId("session-status")).toHaveTextContent("guest");
    expect(screen.getByText("Guest")).toBeInTheDocument();
    expect(localStorage.getItem(ACCESS_TOKEN_KEY)).toBe("stored-token");

    authMocks.currentUser.mockResolvedValueOnce(testUser);
    await act(async () => {
      fireEvent(window, new Event("online"));
    });
    expect(await screen.findByText("Alex Focus")).toBeInTheDocument();
    expect(authMocks.currentUser).toHaveBeenCalledTimes(4);
  });

  it("does not retry on 4xx errors other than 401", async () => {
    localStorage.setItem(ACCESS_TOKEN_KEY, "stored-token");
    authMocks.currentUser.mockRejectedValueOnce(axiosError(403));

    render(
      <AuthProvider>
        <AuthState />
      </AuthProvider>,
    );

    await waitFor(() =>
      expect(screen.getByTestId("session-status")).toHaveTextContent("guest"),
    );
    expect(screen.getByText("Guest")).toBeInTheDocument();
    expect(localStorage.getItem(ACCESS_TOKEN_KEY)).toBe("stored-token");
    expect(authMocks.currentUser).toHaveBeenCalledTimes(1);

    await act(async () => {
      fireEvent(window, new Event("online"));
    });
    expect(authMocks.currentUser).toHaveBeenCalledTimes(1);
    expect(screen.getByText("Guest")).toBeInTheDocument();
  });

  it("does not establish a session when login returns 401", async () => {
    authMocks.login.mockRejectedValueOnce(axiosError(401));

    render(
      <AuthProvider>
        <AuthState />
      </AuthProvider>,
    );

    fireEvent.click(screen.getByRole("button", { name: "Test login" }));
    await waitFor(() => expect(authMocks.login).toHaveBeenCalledTimes(1));
    expect(screen.getByText("Guest")).toBeInTheDocument();
    expect(localStorage.getItem(ACCESS_TOKEN_KEY)).toBeNull();
  });

  it("keeps an existing token when login is rejected (AC-11)", async () => {
    const user = userEvent.setup();
    localStorage.setItem(ACCESS_TOKEN_KEY, "existing-token");
    authMocks.login.mockRejectedValueOnce(axiosError(401));

    render(
      <AuthProvider>
        <AuthState />
      </AuthProvider>,
    );

    expect(await screen.findByText("Alex Focus")).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Test login" }));

    await waitFor(() => expect(authMocks.login).toHaveBeenCalledTimes(1));
    expect(screen.getByText("Alex Focus")).toBeInTheDocument();
    expect(localStorage.getItem(ACCESS_TOKEN_KEY)).toBe("existing-token");
  });

  it("keeps a successful login token in memory and warns when storage is unavailable", async () => {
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
    expect(getAccessToken()).toBe("issued-token");
    expect(screen.getByText("Alex Focus")).toBeInTheDocument();
    expect(screen.getByTestId("storage-warning")).toHaveTextContent("warning");
  });

  it("signs out locally even when server token revocation fails", async () => {
    localStorage.setItem(ACCESS_TOKEN_KEY, "stored-token");
    authMocks.logout.mockRejectedValueOnce(axiosError());

    render(
      <AuthProvider>
        <AuthState />
      </AuthProvider>,
    );

    expect(await screen.findByText("Alex Focus")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Test logout" }));

    await waitFor(() => expect(authMocks.logout).toHaveBeenCalledTimes(1));
    expect(screen.getByText("Guest")).toBeInTheDocument();
    expect(screen.getByTestId("session-status")).toHaveTextContent("guest");
    expect(localStorage.getItem(ACCESS_TOKEN_KEY)).toBeNull();
    expect(authMocks.logout).toHaveBeenCalledWith("stored-token");
  });

  it("clears auth state when another tab removes the bearer token", async () => {
    localStorage.setItem(ACCESS_TOKEN_KEY, "stored-token");

    render(
      <AuthProvider>
        <AuthState />
      </AuthProvider>,
    );

    expect(await screen.findByText("Alex Focus")).toBeInTheDocument();
    fireEvent(
      window,
      new StorageEvent("storage", {
        key: ACCESS_TOKEN_KEY,
        oldValue: "stored-token",
        newValue: null,
      }),
    );

    expect(screen.getByText("Guest")).toBeInTheDocument();
    expect(screen.getByTestId("session-status")).toHaveTextContent("guest");
  });

  it("clears auth state when the API invalidates a token", async () => {
    localStorage.setItem(ACCESS_TOKEN_KEY, "stored-token");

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
