import { AuthProvider } from "@/features/auth/context/AuthContext";
import { useAuth } from "@/features/auth/hooks/useAuth";
import {
  clearAccessToken,
  getAccessToken,
} from "@/features/auth/services/auth-storage";
import {
  act,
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
    authMocks.login.mockResolvedValue({ token: "new-token", user: testUser });
    authMocks.logout.mockResolvedValue("signed out");
  });

  afterEach(() => {
    vi.restoreAllMocks();
    localStorage.clear();
    clearAccessToken();
  });

  it("restores a user from the current token without blocking guest content", async () => {
    localStorage.setItem("ACCESS_TOKEN", "stored-token");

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
  });

  it("clears a token rejected by the current user endpoint", async () => {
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

  it("keeps a token after a network failure and retries when the browser comes online", async () => {
    localStorage.setItem("ACCESS_TOKEN", "stored-token");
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
    expect(localStorage.getItem("ACCESS_TOKEN")).toBe("stored-token");

    authMocks.currentUser.mockResolvedValueOnce(testUser);
    await act(async () => {
      fireEvent(window, new Event("online"));
    });

    expect(await screen.findByText("Alex Focus")).toBeInTheDocument();
    expect(authMocks.currentUser).toHaveBeenCalledTimes(2);
  });

  it("does not clear an existing token after login returns 401", async () => {
    localStorage.setItem("ACCESS_TOKEN", "still-valid-token");
    authMocks.currentUser.mockRejectedValueOnce(axiosError());
    authMocks.login.mockRejectedValueOnce(axiosError(401));

    render(
      <AuthProvider>
        <AuthState />
      </AuthProvider>,
    );

    fireEvent.click(screen.getByRole("button", { name: "Test login" }));
    await waitFor(() => expect(authMocks.login).toHaveBeenCalledTimes(1));
    expect(localStorage.getItem("ACCESS_TOKEN")).toBe("still-valid-token");
  });

  it("keeps a login token in memory and shows a storage warning when storage is blocked", async () => {
    vi.spyOn(Storage.prototype, "setItem").mockImplementation(() => {
      throw new DOMException("Storage is unavailable", "SecurityError");
    });

    render(
      <AuthProvider>
        <AuthState />
      </AuthProvider>,
    );

    fireEvent.click(screen.getByRole("button", { name: "Test login" }));

    await waitFor(() =>
      expect(screen.getByTestId("storage-warning")).toHaveTextContent(
        "warning",
      ),
    );
    expect(getAccessToken()).toBe("new-token");
    expect(localStorage.getItem("ACCESS_TOKEN")).toBeNull();
  });

  it("clears local state immediately and revokes only the captured token on logout", async () => {
    localStorage.setItem("ACCESS_TOKEN", "current-token");
    authMocks.logout.mockReturnValue(new Promise(() => {}));

    render(
      <AuthProvider>
        <AuthState />
      </AuthProvider>,
    );

    expect(await screen.findByText("Alex Focus")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Test logout" }));

    expect(screen.getByText("Guest")).toBeInTheDocument();
    expect(localStorage.getItem("ACCESS_TOKEN")).toBeNull();
    expect(authMocks.logout).toHaveBeenCalledWith("current-token");
  });

  it("updates this tab when another tab removes the token", async () => {
    localStorage.setItem("ACCESS_TOKEN", "stored-token");

    render(
      <AuthProvider>
        <AuthState />
      </AuthProvider>,
    );

    expect(await screen.findByText("Alex Focus")).toBeInTheDocument();
    fireEvent(
      window,
      new StorageEvent("storage", { key: "ACCESS_TOKEN", newValue: null }),
    );

    expect(screen.getByText("Guest")).toBeInTheDocument();
  });
});
