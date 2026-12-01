import axiosClient, { csrfClient } from "@/config/axios";
import {
  AUTH_SESSION_INVALIDATED_EVENT,
  clearLegacyAccessToken,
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
    clearLegacyAccessToken();
    localStorage.clear();
  });

  it("uses same origin credentials without injecting a browser bearer token", async () => {
    expect(axiosClient.defaults.baseURL).toBe("/api");
    expect(axiosClient.defaults.withCredentials).toBe(true);
    expect(axiosClient.defaults.withXSRFToken).toBe(true);
    expect(csrfClient.defaults.withCredentials).toBe(true);
    expect(csrfClient.defaults.withXSRFToken).toBe(true);

    localStorage.setItem("ACCESS_TOKEN", "existing-token");

    await expect(
      axiosClient.post("/session/login", {}, { skipGlobalErrorHandling: true }),
    ).rejects.toMatchObject({ response: { status: 401 } });

    expect(authorizationHeader).toBeUndefined();
    expect(localStorage.getItem("ACCESS_TOKEN")).toBe("existing-token");
    expect(toastMocks.error).not.toHaveBeenCalled();
  });

  it("clears an expired session and emits an event for the auth provider", async () => {
    localStorage.setItem("ACCESS_TOKEN", "expired-token");
    const invalidated = vi.fn();
    window.addEventListener(AUTH_SESSION_INVALIDATED_EVENT, invalidated);

    await expect(axiosClient.get("/protected-resource")).rejects.toMatchObject({
      response: { status: 401 },
    });

    expect(localStorage.getItem("ACCESS_TOKEN")).toBeNull();
    expect(toastMocks.error).toHaveBeenCalledWith(
      "Session expired. Please log in again.",
      { duration: 4000 },
    );
    expect(invalidated).toHaveBeenCalledTimes(1);
    window.removeEventListener(AUTH_SESSION_INVALIDATED_EVENT, invalidated);
  });
});
