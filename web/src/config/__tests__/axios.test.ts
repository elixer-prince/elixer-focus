import axiosClient from "@/config/axios";
import {
  ACCESS_TOKEN_KEY,
  AUTH_SESSION_INVALIDATED_EVENT,
  clearAccessToken,
} from "@/features/auth/services/auth-storage";

const toastMocks = vi.hoisted(() => ({ error: vi.fn() }));

vi.mock("react-hot-toast", () => ({ default: toastMocks }));

describe("shared API error handling", () => {
  const originalAdapter = axiosClient.defaults.adapter;
  let authorizationHeader: unknown;

  beforeEach(() => {
    localStorage.clear();
    toastMocks.error.mockClear();
    authorizationHeader = undefined;
    axiosClient.defaults.adapter = (async (config) => {
      authorizationHeader = config.headers.get("Authorization");
      throw {
        config,
        message: "Unauthorized",
        response: {
          status: 401,
          data: { success: false, message: "Unauthorized" },
        },
      };
    }) as typeof axiosClient.defaults.adapter;
  });

  afterEach(() => {
    axiosClient.defaults.adapter = originalAdapter;
    clearAccessToken();
    localStorage.clear();
  });

  it("uses bearer authorization without browser cookie or CSRF credentials", async () => {
    expect(axiosClient.defaults.baseURL).toBe("http://localhost:8000/api");
    expect(axiosClient.defaults.withCredentials).toBe(false);
    expect(axiosClient.defaults.withXSRFToken).toBe(false);

    localStorage.setItem(ACCESS_TOKEN_KEY, "existing-token");

    await expect(
      axiosClient.get("/protected-resource", { skipGlobalErrorHandling: true }),
    ).rejects.toMatchObject({ response: { status: 401 } });

    expect(authorizationHeader).toBe("Bearer existing-token");
    expect(localStorage.getItem(ACCESS_TOKEN_KEY)).toBe("existing-token");
    expect(toastMocks.error).not.toHaveBeenCalled();
  });

  it("clears an expired session and emits an event for the auth provider", async () => {
    localStorage.setItem(ACCESS_TOKEN_KEY, "expired-token");
    const invalidated = vi.fn();
    window.addEventListener(AUTH_SESSION_INVALIDATED_EVENT, invalidated);

    await expect(axiosClient.get("/protected-resource")).rejects.toMatchObject({
      response: { status: 401 },
    });

    expect(localStorage.getItem(ACCESS_TOKEN_KEY)).toBeNull();
    expect(toastMocks.error).toHaveBeenCalledWith(
      "Session expired. Please log in again.",
      { duration: 4000 },
    );
    expect(invalidated).toHaveBeenCalledTimes(1);
    window.removeEventListener(AUTH_SESSION_INVALIDATED_EVENT, invalidated);
  });
});
