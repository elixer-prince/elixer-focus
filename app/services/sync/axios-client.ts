import axios from "axios";
import * as SecureStore from "expo-secure-store";

import type { ApiErrorResponse } from "@elixer-focus/shared/types";

import { emitUnauthorized } from "./unauthorized-channel";

const API_BASE_URL =
  process.env.EXPO_PUBLIC_API_BASE_URL ?? "http://localhost:8000/api";

declare module "axios" {
  export interface AxiosRequestConfig {
    skipGlobalErrorHandling?: boolean;
  }
}

const axiosClient = axios.create({
  baseURL: API_BASE_URL,
  withCredentials: false,
});

const TOKEN_KEY = "access_token";

export const getAccessToken = async (): Promise<string | null> => {
  try {
    return await SecureStore.getItemAsync(TOKEN_KEY);
  } catch {
    return null;
  }
};

export const setAccessToken = async (token: string): Promise<void> => {
  try {
    await SecureStore.setItemAsync(TOKEN_KEY, token);
  } catch {}
};

export const clearAccessToken = async (): Promise<void> => {
  try {
    await SecureStore.deleteItemAsync(TOKEN_KEY);
  } catch {}
};

axiosClient.interceptors.request.use(async (config) => {
  const token = await getAccessToken();

  if (token && !config.headers.get("Authorization")) {
    config.headers.set("Authorization", `Bearer ${token}`);
  }

  return config;
});

axiosClient.interceptors.response.use(
  (response) => {
    const envelope = response.data;
    if (envelope.success === false) {
      return Promise.reject(new Error(envelope.message));
    }
    return response;
  },
  async (error) => {
    if (error.config?.skipGlobalErrorHandling) {
      throw error;
    }

    if (error.response?.status === 401) {
      await clearAccessToken();
      emitUnauthorized();
    } else if (error.response?.data?.message) {
      const errorData = error.response.data as ApiErrorResponse;
      throw new Error(errorData.message);
    } else if (error.response?.status) {
      throw new Error(`Server error: ${error.response.status}`);
    } else if (error.message) {
      throw new Error(error.message);
    }
    throw error;
  },
);

export default axiosClient;
