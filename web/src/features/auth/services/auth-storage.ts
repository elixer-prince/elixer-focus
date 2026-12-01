export const ACCESS_TOKEN_KEY = "ACCESS_TOKEN";
export const AUTH_SESSION_INVALIDATED_EVENT = "auth:session-invalidated";

export const clearLegacyAccessToken = (): void => {
  try {
    if (typeof window !== "undefined") {
      window.localStorage.removeItem(ACCESS_TOKEN_KEY);
    }
  } catch {
    // Keep the public app usable when browser storage is unavailable.
  }
};
