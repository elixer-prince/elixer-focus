import * as SecureStore from "expo-secure-store";
import axios from "axios";

import { setAccessToken } from "./axios-client";

const API_BASE_URL =
  process.env.EXPO_PUBLIC_API_BASE_URL ?? "http://localhost:8000/api";

const REFRESH_TOKEN_KEY = "refresh_token";

export const setRefreshToken = async (token: string): Promise<void> => {
  try {
    await SecureStore.setItemAsync(REFRESH_TOKEN_KEY, token);
  } catch {}
};

export const getRefreshToken = async (): Promise<string | null> => {
  try {
    return await SecureStore.getItemAsync(REFRESH_TOKEN_KEY);
  } catch {
    return null;
  }
};

export const clearRefreshToken = async (): Promise<void> => {
  try {
    await SecureStore.deleteItemAsync(REFRESH_TOKEN_KEY);
  } catch {}
};

// Kept for sign out and any caller that clears all stored credentials.
export const clearCredentials = async (): Promise<void> => {
  await clearRefreshToken();
};

export const refreshAccessToken = async (): Promise<string | null> => {
  try {
    const refreshToken = await getRefreshToken();

    if (!refreshToken) {
      return null;
    }

    const response = await axios.post(`${API_BASE_URL}/refresh`, {
      refresh_token: refreshToken,
    });

    const data = response.data?.data;

    if (response.data?.success && data?.token) {
      await setAccessToken(data.token as string);

      if (data.refresh_token) {
        await setRefreshToken(data.refresh_token as string);
      }

      return data.token as string;
    }

    return null;
  } catch {
    return null;
  }
};

export const attemptTokenRefresh = async (): Promise<boolean> => {
  const newToken = await refreshAccessToken();
  return newToken !== null;
};
