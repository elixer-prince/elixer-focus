export interface AuthUser {
  id: number;
  name: string;
  email: string;
  email_verified_at: string | null;
}

export interface AuthLoginResponse {
  token: string;
  expires_at: string;
  user: AuthUser;
}

export interface SignupInput {
  name: string;
  email: string;
  password: string;
  password_confirmation: string;
}

export interface ResetPasswordInput {
  email: string;
  token: string;
  password: string;
  password_confirmation: string;
}
