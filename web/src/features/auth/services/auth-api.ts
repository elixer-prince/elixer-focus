import axiosClient from "@/config/axios";
import type { ApiResponse } from "@/types/api";
import type {
  AuthUser,
  LoginResponse,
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

export const authApi = {
  register: (input: SignupInput): Promise<null> =>
    getData(
      axiosClient.post<ApiResponse<null>>(
        "/register",
        { ...input, email: normalizeEmail(input.email) },
        authRequest,
      ),
    ),

  login: (email: string, password: string): Promise<LoginResponse> =>
    getData(
      axiosClient.post<ApiResponse<LoginResponse>>(
        "/login",
        { email: normalizeEmail(email), password, device_name: "web" },
        authRequest,
      ),
    ),

  currentUser: (): Promise<AuthUser> =>
    getData(axiosClient.get<ApiResponse<AuthUser>>("/user", authRequest)),

  logout: (token: string): Promise<string> =>
    getMessage(
      axiosClient.post<ApiResponse<unknown>>("/logout", null, {
        ...authRequest,
        headers: { Authorization: `Bearer ${token}` },
      }),
    ),

  resendVerification: (email: string): Promise<string> =>
    getMessage(
      axiosClient.post<ApiResponse<unknown>>(
        "/email/verification-notification",
        { email: normalizeEmail(email) },
        authRequest,
      ),
    ),

  requestPasswordReset: (email: string): Promise<string> =>
    getMessage(
      axiosClient.post<ApiResponse<unknown>>(
        "/forgot-password",
        { email: normalizeEmail(email) },
        authRequest,
      ),
    ),

  resetPassword: (input: ResetPasswordInput): Promise<string> =>
    getMessage(
      axiosClient.post<ApiResponse<unknown>>(
        "/reset-password",
        { ...input, email: normalizeEmail(input.email) },
        authRequest,
      ),
    ),
};
