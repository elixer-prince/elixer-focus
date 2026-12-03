import {
  AuthContext,
  type AuthSessionStatus,
} from "@/features/auth/context/auth-context";
import { authApi } from "@/features/auth/services/auth-api";
import {
  ACCESS_TOKEN_KEY,
  AUTH_SESSION_INVALIDATED_EVENT,
  clearAccessToken,
  getAccessToken,
  setAccessToken,
} from "@/features/auth/services/auth-storage";
import type {
  AuthUser,
  ResetPasswordInput,
  SignupInput,
} from "@/features/auth/types";
import axios from "axios";
import toast from "react-hot-toast";
import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type PropsWithChildren,
} from "react";

export const AuthProvider = ({ children }: PropsWithChildren) => {
  const [user, setUser] = useState<AuthUser | null>(null);
  const [sessionStatus, setSessionStatus] =
    useState<AuthSessionStatus>("checking");
  const [storageWarning, setStorageWarning] = useState(false);
  const restoreRequestId = useRef(0);
  const retryWhenOnline = useRef(false);
  const MAX_SESSION_RESTORE_RETRIES = 2;
  const SESSION_RESTORE_RETRY_BACKOFF_MS = 1000;

  const restoreSession = useCallback(async (attempt = 0): Promise<void> => {
    const requestId = ++restoreRequestId.current;
    setUser(null);
    setSessionStatus("checking");

    if (!getAccessToken()) {
      setSessionStatus("guest");
      retryWhenOnline.current = false;
      return;
    }

    try {
      const currentUser = await authApi.currentUser();
      if (requestId !== restoreRequestId.current) return;
      setUser(currentUser);
      setSessionStatus("authenticated");
      retryWhenOnline.current = false;
    } catch (error) {
      if (requestId !== restoreRequestId.current) return;
      setUser(null);
      setSessionStatus("guest");
      const status = axios.isAxiosError(error)
        ? error.response?.status
        : undefined;
      if (status === 401) {
        clearAccessToken();
        retryWhenOnline.current = false;
        return;
      }
      const isServerError = status !== undefined && status >= 500;
      if (isServerError && attempt < MAX_SESSION_RESTORE_RETRIES) {
        // Transient server error: retry a limited number of times with
        // backoff so a brief outage does not strand the session as guest.
        await new Promise((resolve) =>
          setTimeout(resolve, SESSION_RESTORE_RETRY_BACKOFF_MS * (attempt + 1)),
        );
        if (requestId !== restoreRequestId.current) return;
        void restoreSession(attempt + 1);
        return;
      }
      retryWhenOnline.current =
        isServerError || !axios.isAxiosError(error) || !error.response;
    }
  }, []);

  useEffect(() => {
    void restoreSession();

    const handleOnline = () => {
      if (retryWhenOnline.current) void restoreSession();
    };

    const handleSessionInvalidated = () => {
      restoreRequestId.current += 1;
      retryWhenOnline.current = false;
      clearAccessToken();
      setUser(null);
      setSessionStatus("guest");
      setStorageWarning(false);
    };

    const handleStorage = (event: StorageEvent) => {
      if (event.key === ACCESS_TOKEN_KEY && event.newValue === null) {
        handleSessionInvalidated();
      }
    };

    window.addEventListener("online", handleOnline);
    window.addEventListener(
      AUTH_SESSION_INVALIDATED_EVENT,
      handleSessionInvalidated,
    );
    window.addEventListener("storage", handleStorage);

    return () => {
      window.removeEventListener("online", handleOnline);
      window.removeEventListener(
        AUTH_SESSION_INVALIDATED_EVENT,
        handleSessionInvalidated,
      );
      window.removeEventListener("storage", handleStorage);
    };
  }, [restoreSession]);

  const login = useCallback(async (email: string, password: string) => {
    const session = await authApi.login(email, password);
    const tokenPersisted = setAccessToken(session.token);
    restoreRequestId.current += 1;
    setStorageWarning(!tokenPersisted);
    retryWhenOnline.current = false;
    setUser(session.user);
    setSessionStatus("authenticated");
  }, []);

  const signup = useCallback(async (input: SignupInput) => {
    await authApi.register(input);
  }, []);

  const resendVerification = useCallback((email: string) => {
    return authApi.resendVerification(email);
  }, []);

  const requestPasswordReset = useCallback((email: string) => {
    return authApi.requestPasswordReset(email);
  }, []);

  const resetPassword = useCallback(async (input: ResetPasswordInput) => {
    const message = await authApi.resetPassword(input);
    restoreRequestId.current += 1;
    clearAccessToken();
    retryWhenOnline.current = false;
    setUser(null);
    setSessionStatus("guest");
    setStorageWarning(false);
    return message;
  }, []);

  const logout = useCallback(async () => {
    const token = getAccessToken();
    restoreRequestId.current += 1;
    clearAccessToken();
    retryWhenOnline.current = false;
    setUser(null);
    setSessionStatus("guest");
    setStorageWarning(false);

    if (!token) return;

    try {
      await authApi.logout(token);
    } catch {
      toast.error(
        "You are signed out here, but the server could not revoke your token. It may remain valid until it expires.",
      );
    }
  }, []);

  const dismissStorageWarning = useCallback(() => setStorageWarning(false), []);

  return (
    <AuthContext.Provider
      value={{
        user,
        sessionStatus,
        storageWarning,
        dismissStorageWarning,
        login,
        signup,
        resendVerification,
        requestPasswordReset,
        resetPassword,
        logout,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
};
