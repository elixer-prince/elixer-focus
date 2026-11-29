export const ACCESS_TOKEN_KEY = "ACCESS_TOKEN";
export const AUTH_SESSION_INVALIDATED_EVENT = "auth:session-invalidated";

let memoryToken: string | null = null;

const getStorage = (): Storage | null => {
  try {
    return typeof window === "undefined" ? null : window.localStorage;
  } catch {
    return null;
  }
};

export const getAccessToken = (): string | null => {
  const storage = getStorage();
  if (!storage) return memoryToken;

  try {
    return storage.getItem(ACCESS_TOKEN_KEY) ?? memoryToken;
  } catch {
    return memoryToken;
  }
};

export const storeAccessToken = (token: string): boolean => {
  const storage = getStorage();
  if (!storage) {
    memoryToken = token;
    return false;
  }

  try {
    storage.setItem(ACCESS_TOKEN_KEY, token);
    memoryToken = null;
    return true;
  } catch {
    memoryToken = token;
    return false;
  }
};

export const clearAccessToken = (): void => {
  memoryToken = null;
  const storage = getStorage();
  if (!storage) return;

  try {
    storage.removeItem(ACCESS_TOKEN_KEY);
  } catch {
    // Keep the public app usable when browser storage is unavailable.
  }
};
