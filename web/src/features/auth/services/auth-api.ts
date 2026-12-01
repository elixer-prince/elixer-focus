import axiosClient, { csrfClient } from "@/config/axios";
import type { ApiResponse } from "@/types/api";
import type {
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

const requestCsrfCookie = () =>
  csrfClient.get("/sanctum/csrf-cookie", authRequest);

const postData = async <T>(url: string, data: unknown): Promise<T> => {
  await requestCsrfCookie();
  return getData(axiosClient.post<ApiResponse<T>>(url, data, authRequest));
};

const postMessage = async (url: string, data: unknown): Promise<string> => {
  await requestCsrfCookie();
  return getMessage(
    axiosClient.post<ApiResponse<unknown>>(url, data, authRequest),
  );
};

export const authApi = {
  register: (input: SignupInput): Promise<null> =>
    postData("/register", { ...input, email: normalizeEmail(input.email) }),

  login: (email: string, password: string): Promise<AuthUser> =>
    postData("/session/login", { email: normalizeEmail(email), password }),

  currentUser: (): Promise<AuthUser> =>
    getData(axiosClient.get<ApiResponse<AuthUser>>("/user", authRequest)),

  logout: (): Promise<string> => postMessage("/session/logout", null),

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
