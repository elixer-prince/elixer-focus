export const ACCESS_TOKEN_KEY = "ACCESS_TOKEN";
export const AUTH_SESSION_INVALIDATED_EVENT = "auth:session-invalidated";

let memoryAccessToken: string | null = null;

export const getAccessToken = (): string | null => {
  if (typeof window === "undefined") return memoryAccessToken;

  try {
    const storedToken = window.localStorage.getItem(ACCESS_TOKEN_KEY);
    if (storedToken) memoryAccessToken = storedToken;
    return storedToken ?? memoryAccessToken;
  } catch {
    return memoryAccessToken;
  }
};

export const setAccessToken = (token: string): boolean => {
  memoryAccessToken = token;

  try {
    if (typeof window === "undefined") return false;
    window.localStorage.setItem(ACCESS_TOKEN_KEY, token);
    return true;
  } catch {
    return false;
  }
};

export const clearAccessToken = (): void => {
  memoryAccessToken = null;

  try {
    if (typeof window !== "undefined") {
      window.localStorage.removeItem(ACCESS_TOKEN_KEY);
    }
  } catch {
    // Keep the public app usable when browser storage is unavailable.
  }
};
