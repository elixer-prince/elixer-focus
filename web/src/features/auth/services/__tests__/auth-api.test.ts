const apiMocks = vi.hoisted(() => ({
  get: vi.fn(),
  post: vi.fn(),
}));

vi.mock("@/config/axios", () => ({
  default: apiMocks,
}));

import { authApi } from "@/features/auth/services/auth-api";

const response = (data: unknown, message = "ok") => ({
  data: { success: true, data, message },
});

describe("auth API client", () => {
  beforeEach(() => {
    vi.clearAllMocks();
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
  });

  it("uses the bearer token login route with the fixed web device name", async () => {
    const user = {
      id: 8,
      name: "Alex Focus",
      email: "alex@example.com",
      email_verified_at: "2026-11-29T00:00:00.000Z",
    };
    const session = {
      token: "web-token",
      expires_at: "2026-12-29T00:00:00.000Z",
      user,
    };
    apiMocks.post.mockResolvedValue(response(session));

    await expect(
      authApi.login(" Alex@Example.com ", "secret"),
    ).resolves.toEqual(session);
    expect(apiMocks.post).toHaveBeenCalledWith(
      "/login",
      { email: "alex@example.com", password: "secret", device_name: "web" },
      { skipGlobalErrorHandling: true },
    );
  });

  it("uses the current user endpoint and revokes the current bearer token", async () => {
    apiMocks.get.mockResolvedValue(response({ id: 8, name: "Alex Focus" }));
    apiMocks.post.mockResolvedValue(response(null, "signed out"));

    await authApi.currentUser();
    await authApi.logout("stored-token");

    expect(apiMocks.get).toHaveBeenCalledWith("/user", {
      skipGlobalErrorHandling: true,
    });
    expect(apiMocks.post).toHaveBeenCalledWith("/logout", null, {
      skipGlobalErrorHandling: true,
      headers: { Authorization: "Bearer stored-token" },
    });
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
  });
});
