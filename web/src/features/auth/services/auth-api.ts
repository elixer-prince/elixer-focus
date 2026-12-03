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

  // The token is accepted for caller-side tracking, but revocation happens
  // through the bearer token the axios interceptor attaches to the request,
  // so the body stays null (the backend revokes the current bearer token).
  logout: (_token?: string): Promise<string> =>
    getMessage(
      axiosClient.post<ApiResponse<unknown>>("/logout", null, authRequest),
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
