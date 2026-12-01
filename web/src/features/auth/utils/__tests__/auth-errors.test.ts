import { getAuthRequestError } from "@/features/auth/utils/auth-errors";

describe("auth request error mapping", () => {
  it("maps validation errors to the corresponding fields", () => {
    const error = Object.assign(new Error("invalid fields"), {
      isAxiosError: true,
      response: {
        status: 422,
        data: {
          success: false,
          message: "The given data was invalid.",
          errors: {
            email: ["Enter a valid address."],
            password: ["Use a longer password."],
          },
        },
      },
    });

    expect(getAuthRequestError(error, "Request failed")).toEqual({
      status: 422,
      message: "The given data was invalid.",
      fieldErrors: {
        email: "Enter a valid address.",
        password: "Use a longer password.",
      },
    });
  });

  it("includes the API retry delay when rate limited", () => {
    const error = Object.assign(new Error("too many requests"), {
      isAxiosError: true,
      response: {
        status: 429,
        headers: { "retry-after": "60" },
        data: { success: false, message: "Too many requests." },
      },
    });

    expect(getAuthRequestError(error, "Request failed").message).toContain(
      "60 seconds",
    );
  });

  it("shows a clear unavailable message when hosted auth is disabled", () => {
    const error = Object.assign(new Error("unavailable"), {
      isAxiosError: true,
      response: {
        status: 503,
        data: {
          success: false,
          message: "Authentication is temporarily unavailable.",
        },
      },
    });

    expect(getAuthRequestError(error, "Request failed").message).toBe(
      "Account services are temporarily unavailable. Please try again later.",
    );
  });
});
