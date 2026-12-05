import axios from "axios";
import type { ApiErrorResponse } from "@/types/api";

export interface AuthRequestError {
  status?: number;
  message: string;
  fieldErrors: Record<string, string>;
}

const retryDelayMessage = (value: unknown): string | null => {
  if (typeof value !== "string" && typeof value !== "number") return null;
  const raw = String(value).trim();
  if (!raw) return null;

  const seconds = Number(raw);
  const delaySeconds = Number.isFinite(seconds)
    ? Math.max(1, Math.ceil(seconds))
    : Math.max(1, Math.ceil((Date.parse(raw) - Date.now()) / 1000));
  if (!Number.isFinite(delaySeconds)) return null;

  return `Please wait ${delaySeconds} seconds before trying again.`;
};

export const getAuthRequestError = (
  error: unknown,
  fallbackMessage: string,
): AuthRequestError => {
  if (!axios.isAxiosError(error)) {
    return { message: fallbackMessage, fieldErrors: {} };
  }

  const status = error.response?.status;
  const body = error.response?.data as ApiErrorResponse | undefined;
  const fieldErrors = Object.fromEntries(
    Object.entries(body?.errors ?? {}).flatMap(([field, messages]) =>
      Array.isArray(messages) && messages[0] ? [[field, messages[0]]] : [],
    ),
  );
  const retryMessage =
    status === 429
      ? retryDelayMessage(error.response?.headers?.["retry-after"])
      : null;
  const unavailableMessage =
    status === 503
      ? "Account services are temporarily unavailable. Please try again later."
      : null;

  return {
    status,
    message:
      unavailableMessage ??
      retryMessage ??
      (status === 429
        ? "Too many requests. Please try again later."
        : body?.message || fallbackMessage),
    fieldErrors,
  };
};

export const isValidEmail = (email: string): boolean =>
  /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim());
