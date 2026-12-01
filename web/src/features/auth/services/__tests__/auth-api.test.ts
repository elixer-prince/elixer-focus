const apiMocks = vi.hoisted(() => ({
  get: vi.fn(),
  post: vi.fn(),
  csrfGet: vi.fn(),
}));

vi.mock("@/config/axios", () => ({
  default: apiMocks,
  csrfClient: { get: apiMocks.csrfGet },
}));

import { authApi } from "@/features/auth/services/auth-api";

const response = (data: unknown, message = "ok") => ({
  data: { success: true, data, message },
});

describe("auth API client", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    apiMocks.csrfGet.mockResolvedValue({ status: 204 });
  });

  it("normalizes signup email and sends only the documented fields", async () => {
    apiMocks.post.mockResolvedValue(response(null, "accepted"));

    await authApi.register({
      name: "Alex Focus",
      email: "  Alex@Example.com ",
      password: "long-password",
      password_confirmation: "long-password",
    });

    expect(apiMocks.post).toHaveBeenCalledWith(
      "/register",
      {
        name: "Alex Focus",
        email: "alex@example.com",
        password: "long-password",
        password_confirmation: "long-password",
      },
      { skipGlobalErrorHandling: true },
    );
    expect(apiMocks.csrfGet).toHaveBeenCalledWith("/sanctum/csrf-cookie", {
      skipGlobalErrorHandling: true,
    });
    expect(apiMocks.csrfGet.mock.invocationCallOrder[0]).toBeLessThan(
      apiMocks.post.mock.invocationCallOrder[0],
    );
  });

  it("uses the browser session login route without returning a token", async () => {
    const user = {
      id: 8,
      name: "Alex Focus",
      email: "alex@example.com",
      email_verified_at: "2026-11-29T00:00:00.000Z",
    };
    apiMocks.post.mockResolvedValue(response(user));

    await expect(
      authApi.login(" Alex@Example.com ", "secret"),
    ).resolves.toEqual(user);
    expect(apiMocks.post).toHaveBeenCalledWith(
      "/session/login",
      { email: "alex@example.com", password: "secret" },
      { skipGlobalErrorHandling: true },
    );
    expect(apiMocks.csrfGet).toHaveBeenCalledTimes(1);
  });

  it("uses the current user endpoint and browser session logout", async () => {
    apiMocks.get.mockResolvedValue(response({ id: 8, name: "Alex Focus" }));
    apiMocks.post.mockResolvedValue(response(null, "signed out"));

    await authApi.currentUser();
    await authApi.logout();

    expect(apiMocks.get).toHaveBeenCalledWith("/user", {
      skipGlobalErrorHandling: true,
    });
    expect(apiMocks.post).toHaveBeenCalledWith("/session/logout", null, {
      skipGlobalErrorHandling: true,
    });
    expect(apiMocks.csrfGet).toHaveBeenCalledTimes(1);
  });

  it("normalizes email for resend and password recovery requests", async () => {
    apiMocks.post.mockResolvedValue(response(null, "generic"));

    await authApi.resendVerification(" User@Example.com ");
    await authApi.requestPasswordReset(" User@Example.com ");
    await authApi.resetPassword({
      email: " User@Example.com ",
      token: "reset-token",
      password: "new-password",
      password_confirmation: "new-password",
    });

    expect(apiMocks.post).toHaveBeenNthCalledWith(
      1,
      "/email/verification-notification",
      { email: "user@example.com" },
      { skipGlobalErrorHandling: true },
    );
    expect(apiMocks.post).toHaveBeenNthCalledWith(
      2,
      "/forgot-password",
      { email: "user@example.com" },
      { skipGlobalErrorHandling: true },
    );
    expect(apiMocks.post).toHaveBeenNthCalledWith(
      3,
      "/reset-password",
      {
        email: "user@example.com",
        token: "reset-token",
        password: "new-password",
        password_confirmation: "new-password",
      },
      { skipGlobalErrorHandling: true },
    );
    expect(apiMocks.csrfGet).toHaveBeenCalledTimes(3);
  });
});
