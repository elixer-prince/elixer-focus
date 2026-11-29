import type {
  AuthUser,
  ResetPasswordInput,
  SignupInput,
} from "@/features/auth/types";
import { createContext } from "react";

export type AuthSessionStatus = "checking" | "authenticated" | "guest";

export interface AuthContextValue {
  user: AuthUser | null;
  sessionStatus: AuthSessionStatus;
  storageWarning: boolean;
  dismissStorageWarning: () => void;
  login: (email: string, password: string) => Promise<void>;
  signup: (input: SignupInput) => Promise<void>;
  resendVerification: (email: string) => Promise<string>;
  requestPasswordReset: (email: string) => Promise<string>;
  resetPassword: (input: ResetPasswordInput) => Promise<string>;
  logout: () => Promise<void>;
}

export const AuthContext = createContext<AuthContextValue | null>(null);
