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

const axiosClient = axios.create({
  baseURL: "/api",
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
