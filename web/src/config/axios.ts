import axios from "axios";
import toast from "react-hot-toast";

import {
  AUTH_SESSION_INVALIDATED_EVENT,
  clearAccessToken,
  getAccessToken,
} from "@/features/auth/services/auth-storage";
import type { ApiErrorResponse } from "@/types/api";

declare module "axios" {
  export interface AxiosRequestConfig {
    skipGlobalErrorHandling?: boolean;
  }
}

// `VITE_BASE_API_URL` is the API origin (e.g. http://localhost:8000). The API
// routes live under the `/api` path on that origin, so it is appended here.
// Requests go directly to the API host (cross-origin, handled by CORS) instead
// of relying on a same-origin proxy that may not be configured — that proxy
// dependency was the source of the wrong base URL display and 405 responses.
// Falls back to the relative `/api` proxy path when the env var is unset.
const apiOrigin = (import.meta.env.VITE_BASE_API_URL ?? "").replace(/\/$/, "");
const apiBaseUrl = apiOrigin ? `${apiOrigin}/api` : "/api";

const axiosClient = axios.create({
  baseURL: apiBaseUrl,
  withCredentials: false,
  withXSRFToken: false,
});

axiosClient.interceptors.request.use((config) => {
  const token = getAccessToken();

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
  (error) => {
    if (error.config?.skipGlobalErrorHandling) {
      throw error;
    }

    if (error.response?.status === 401) {
      clearAccessToken();
      if (typeof window !== "undefined") {
        window.dispatchEvent(new Event(AUTH_SESSION_INVALIDATED_EVENT));
      }
      toast.error("Session expired. Please log in again.", { duration: 4000 });
    } else if (error.response?.data?.message) {
      const errorData = error.response.data as ApiErrorResponse;
      toast.error(errorData.message, { duration: 4000 });
    } else if (error.response?.status) {
      toast.error(`Server error: ${error.response.status}`, { duration: 4000 });
    } else if (error.message) {
      toast.error(error.message, { duration: 4000 });
    }
    throw error;
  },
);

export default axiosClient;
