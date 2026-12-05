import axiosClient from "@/config/axios";
import type { ApiResponse } from "@/types/api";
import type {
  AuthLoginResponse,
  AuthUser,
  ResetPasswordInput,
  SignupInput,
} from "@/features/auth/types";
import type { AxiosResponse } from "axios";

const authRequest = { skipGlobalErrorHandling: true };

const getData = async <T>(
  request: Promise<AxiosResponse<ApiResponse<T>>>,
): Promise<T> => (await request).data.data;

const getMessage = async (
  request: Promise<AxiosResponse<ApiResponse<unknown>>>,
): Promise<string> => (await request).data.message;

const normalizeEmail = (email: string): string => email.trim().toLowerCase();

const postData = async <T>(url: string, data: unknown): Promise<T> => {
  return getData(axiosClient.post<ApiResponse<T>>(url, data, authRequest));
};

const postMessage = async (url: string, data: unknown): Promise<string> => {
  return getMessage(
    axiosClient.post<ApiResponse<unknown>>(url, data, authRequest),
  );
};

export const authApi = {
  register: (input: SignupInput): Promise<null> =>
    postData("/register", { ...input, email: normalizeEmail(input.email) }),

  login: (email: string, password: string): Promise<AuthLoginResponse> =>
    postData("/login", {
      email: normalizeEmail(email),
      password,
      device_name: "web",
    }),

  currentUser: (): Promise<AuthUser> =>
    getData(axiosClient.get<ApiResponse<AuthUser>>("/user", authRequest)),

  // The token is sent as an explicit bearer header because logout clears
  // stored access before this call, so the axios interceptor has nothing
  // left to attach. Revocation still targets the current bearer token.
  logout: (token?: string): Promise<string> =>
    getMessage(
      axiosClient.post<ApiResponse<unknown>>(
        "/logout",
        null,
        token
          ? {
              ...authRequest,
              headers: { Authorization: `Bearer ${token}` },
            }
          : authRequest,
      ),
    ),

  resendVerification: (email: string): Promise<string> =>
    postMessage("/email/verification-notification", {
      email: normalizeEmail(email),
    }),

  requestPasswordReset: (email: string): Promise<string> =>
    postMessage("/forgot-password", { email: normalizeEmail(email) }),

  resetPassword: (input: ResetPasswordInput): Promise<string> =>
    postMessage("/reset-password", {
      ...input,
      email: normalizeEmail(input.email),
    }),
};
