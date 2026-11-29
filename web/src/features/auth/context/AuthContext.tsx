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
  storeAccessToken,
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
    const token = getAccessToken();
    const requestId = ++restoreRequestId.current;

    if (!token) {
      retryWhenOnline.current = false;
      setUser(null);
      setSessionStatus("guest");
      return;
    }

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
        clearAccessToken();
        retryWhenOnline.current = false;
      } else if (!axios.isAxiosError(error) || !error.response) {
        retryWhenOnline.current = true;
      }
    }
  }, []);

  useEffect(() => {
    void restoreSession();

    const handleOnline = () => {
      if (retryWhenOnline.current) void restoreSession();
    };

    const handleStorage = (event: StorageEvent) => {
      if (event.key !== ACCESS_TOKEN_KEY && event.key !== null) return;
      if (event.newValue === null) {
        restoreRequestId.current += 1;
        retryWhenOnline.current = false;
        clearAccessToken();
        setUser(null);
        setSessionStatus("guest");
        setStorageWarning(false);
      } else {
        void restoreSession();
      }
    };

    const handleSessionInvalidated = () => {
      restoreRequestId.current += 1;
      retryWhenOnline.current = false;
      setUser(null);
      setSessionStatus("guest");
      setStorageWarning(false);
    };

    window.addEventListener("online", handleOnline);
    window.addEventListener("storage", handleStorage);
    window.addEventListener(
      AUTH_SESSION_INVALIDATED_EVENT,
      handleSessionInvalidated,
    );

    return () => {
      window.removeEventListener("online", handleOnline);
      window.removeEventListener("storage", handleStorage);
      window.removeEventListener(
        AUTH_SESSION_INVALIDATED_EVENT,
        handleSessionInvalidated,
      );
    };
  }, [restoreSession]);

  const login = useCallback(async (email: string, password: string) => {
    const response = await authApi.login(email, password);
    restoreRequestId.current += 1;
    setStorageWarning(!storeAccessToken(response.token));
    retryWhenOnline.current = false;
    setUser(response.user);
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
        "You are signed out, but the server could not confirm token revocation.",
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
