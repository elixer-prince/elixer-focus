import { Button, Input } from "@/components/ui";
import AuthMessage from "@/features/auth/components/AuthMessage";
import AuthPageHeading from "@/features/auth/components/AuthPageHeading";
import PasswordField from "@/features/auth/components/PasswordField";
import { useAuth } from "@/features/auth/hooks/useAuth";
import {
  getAuthRequestError,
  isValidEmail,
} from "@/features/auth/utils/auth-errors";
import { getAuthReturnTo } from "@/features/auth/utils/auth-navigation";
import { type FormEvent, useEffect, useState } from "react";
import { Link, useLocation, useNavigate } from "react-router";

interface LoginRouteState {
  email?: string;
  resetSuccess?: boolean;
  verificationSuccess?: boolean;
}

const LoginRoute = () => {
  const location = useLocation();
  const navigate = useNavigate();
  const { user, login, resendVerification } = useAuth();
  const routeState = location.state as LoginRouteState | null;
  const initialQuery = new URLSearchParams(location.search);
  const [email, setEmail] = useState(
    () => routeState?.email ?? initialQuery.get("email") ?? "",
  );
  const [password, setPassword] = useState("");
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [requestError, setRequestError] = useState<string | null>(null);
  const statusMessage = (() => {
    if (routeState?.resetSuccess)
      return "Your password has been updated. Sign in with your new password.";
    if (
      routeState?.verificationSuccess ||
      initialQuery.get("verified") === "1"
    ) {
      return "Your email is verified. Sign in to continue.";
    }
    return null;
  })();
  const [verificationFailed] = useState(
    () => initialQuery.get("verification") === "failed",
  );
  const [verificationNotice, setVerificationNotice] = useState<string | null>(
    null,
  );
  const [verificationNoticeIsError, setVerificationNoticeIsError] =
    useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isResending, setIsResending] = useState(false);

  useEffect(() => {
    if (user) navigate(getAuthReturnTo(location.state), { replace: true });
  }, [location.state, navigate, user]);

  useEffect(() => {
    const query = new URLSearchParams(location.search);
    const hasAuthQuery = ["verified", "email", "verification"].some((key) =>
      query.has(key),
    );
    if (!hasAuthQuery) return;

    navigate(
      { pathname: location.pathname, hash: location.hash },
      { replace: true, state: location.state },
    );
  }, [
    location.hash,
    location.pathname,
    location.search,
    location.state,
    navigate,
  ]);

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const nextFieldErrors: Record<string, string> = {};
    if (!isValidEmail(email))
      nextFieldErrors.email = "Enter a valid email address.";
    if (!password) nextFieldErrors.password = "Enter your password.";
    setFieldErrors(nextFieldErrors);
    setRequestError(null);
    setVerificationNotice(null);
    if (Object.keys(nextFieldErrors).length > 0) return;

    setIsSubmitting(true);
    try {
      await login(email, password);
    } catch (error) {
      const failure = getAuthRequestError(
        error,
        "We could not sign you in. Please try again.",
      );
      setFieldErrors(failure.fieldErrors);
      if (failure.status === 401) {
        setRequestError("Email or password is incorrect.");
      } else if (failure.status === 403) {
        setRequestError("Verify your email address before signing in.");
      } else {
        setRequestError(failure.message);
      }
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleResendVerification = async () => {
    if (!isValidEmail(email)) {
      setFieldErrors((errors) => ({
        ...errors,
        email: "Enter a valid email address.",
      }));
      setVerificationNotice(null);
      return;
    }

    setIsResending(true);
    setVerificationNotice(null);
    setVerificationNoticeIsError(false);
    try {
      await resendVerification(email);
      setVerificationNotice(
        "If an account needs verification, a new link will be sent.",
      );
    } catch (error) {
      setVerificationNotice(
        getAuthRequestError(
          error,
          "We could not send a new link. Please try again.",
        ).message,
      );
      setVerificationNoticeIsError(true);
    } finally {
      setIsResending(false);
    }
  };

  return (
    <div className="space-y-6">
      <AuthPageHeading
        eyebrow="Your account"
        title="Welcome back"
        description="Sign in to pick up where you left off. You can keep using the app without an account."
      />

      {statusMessage && (
        <AuthMessage tone="success">{statusMessage}</AuthMessage>
      )}
      {verificationFailed && (
        <AuthMessage>
          This verification link could not be confirmed. Enter your email below
          to request another link.
        </AuthMessage>
      )}
      {requestError && <AuthMessage tone="error">{requestError}</AuthMessage>}

      <form className="space-y-4" onSubmit={handleSubmit} noValidate>
        <Input
          label="Email address"
          name="email"
          type="email"
          autoComplete="email"
          inputMode="email"
          required
          value={email}
          error={Boolean(fieldErrors.email)}
          helperText={fieldErrors.email}
          onChange={(event) => setEmail(event.target.value)}
        />
        <PasswordField
          label="Password"
          name="password"
          autoComplete="current-password"
          required
          value={password}
          error={Boolean(fieldErrors.password)}
          helperText={fieldErrors.password}
          onChange={(event) => setPassword(event.target.value)}
        />
        <div className="flex justify-end">
          <Link
            className="link link-primary inline-flex min-h-11 items-center text-sm"
            to="/auth/forgot-password"
            state={location.state}
          >
            Forgot password?
          </Link>
        </div>
        <Button className="w-full" type="submit" loading={isSubmitting}>
          Sign in
        </Button>
      </form>

      {(verificationFailed ||
        requestError === "Verify your email address before signing in.") && (
        <div className="space-y-3">
          {verificationNotice && (
            <AuthMessage tone={verificationNoticeIsError ? "error" : "info"}>
              {verificationNotice}
            </AuthMessage>
          )}
          <Button
            className="w-full"
            color="outline"
            loading={isResending}
            onClick={handleResendVerification}
          >
            Send a new verification link
          </Button>
        </div>
      )}

      <p className="border-base-content/10 border-t pt-5 text-center text-sm">
        New to Elixer Focus?{" "}
        <Link
          className="link link-primary inline-flex min-h-11 items-center font-semibold"
          to="/auth/signup"
          state={location.state}
        >
          Create an account
        </Link>
      </p>
    </div>
  );
};

export default LoginRoute;
