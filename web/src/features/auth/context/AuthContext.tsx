import {
  AuthContext,
  type AuthSessionStatus,
} from "@/features/auth/context/auth-context";
import { authApi } from "@/features/auth/services/auth-api";
import {
  AUTH_SESSION_INVALIDATED_EVENT,
  clearLegacyAccessToken,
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

  const restoreSession = useCallback(async () => {
    const requestId = ++restoreRequestId.current;
    setUser(null);
    setSessionStatus("checking");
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
        clearLegacyAccessToken();
        retryWhenOnline.current = false;
      } else if (!axios.isAxiosError(error) || !error.response) {
        retryWhenOnline.current = true;
      }
    }
  }, []);

  useEffect(() => {
    clearLegacyAccessToken();
    void restoreSession();

    const handleOnline = () => {
      if (retryWhenOnline.current) void restoreSession();
    };

    const handleSessionInvalidated = () => {
      restoreRequestId.current += 1;
      retryWhenOnline.current = false;
      setUser(null);
      setSessionStatus("guest");
      setStorageWarning(false);
    };

    window.addEventListener("online", handleOnline);
    window.addEventListener(
      AUTH_SESSION_INVALIDATED_EVENT,
      handleSessionInvalidated,
    );

    return () => {
      window.removeEventListener("online", handleOnline);
      window.removeEventListener(
        AUTH_SESSION_INVALIDATED_EVENT,
        handleSessionInvalidated,
      );
    };
  }, [restoreSession]);

  const login = useCallback(async (email: string, password: string) => {
    const user = await authApi.login(email, password);
    restoreRequestId.current += 1;
    setStorageWarning(false);
    retryWhenOnline.current = false;
    setUser(user);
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
    clearLegacyAccessToken();
    retryWhenOnline.current = false;
    setUser(null);
    setSessionStatus("guest");
    setStorageWarning(false);
    return message;
  }, []);

  const logout = useCallback(async () => {
    try {
      await authApi.logout();
      restoreRequestId.current += 1;
      clearLegacyAccessToken();
      retryWhenOnline.current = false;
      setUser(null);
      setSessionStatus("guest");
      setStorageWarning(false);
    } catch {
      toast.error(
        "We could not reach the server. You are still signed in. Try signing out again.",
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
