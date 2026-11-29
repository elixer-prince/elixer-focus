import { Button } from "@/components/ui";
import AuthMessage from "@/features/auth/components/AuthMessage";
import AuthPageHeading from "@/features/auth/components/AuthPageHeading";
import PasswordField from "@/features/auth/components/PasswordField";
import { useAuth } from "@/features/auth/hooks/useAuth";
import { getAuthRequestError } from "@/features/auth/utils/auth-errors";
import { type FormEvent, useEffect, useState } from "react";
import { Link, useLocation, useNavigate } from "react-router";

const ResetPasswordRoute = () => {
  const location = useLocation();
  const navigate = useNavigate();
  const initialQuery = new URLSearchParams(location.search);
  const [email] = useState(() => initialQuery.get("email") ?? "");
  const [token, setToken] = useState(() => initialQuery.get("token") ?? "");
  const [password, setPassword] = useState("");
  const [passwordConfirmation, setPasswordConfirmation] = useState("");
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [requestError, setRequestError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const { resetPassword } = useAuth();

  useEffect(() => {
    const query = new URLSearchParams(location.search);
    if (!query.has("email") && !query.has("token")) return;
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
    if (password.length < 12 || password.length > 128) {
      nextFieldErrors.password = "Use 12 to 128 characters.";
    }
    if (passwordConfirmation !== password) {
      nextFieldErrors.password_confirmation = "Passwords do not match.";
    }
    setFieldErrors(nextFieldErrors);
    setRequestError(null);
    if (Object.keys(nextFieldErrors).length > 0) return;

    setIsSubmitting(true);
    try {
      await resetPassword({
        email,
        token,
        password,
        password_confirmation: passwordConfirmation,
      });
      setToken("");
      navigate("/auth/login", {
        replace: true,
        state: { email, resetSuccess: true },
      });
    } catch (error) {
      const failure = getAuthRequestError(
        error,
        "We could not reset your password. Please try again.",
      );
      setFieldErrors(failure.fieldErrors);
      setRequestError(
        failure.status === 422 && Object.keys(failure.fieldErrors).length === 0
          ? "This reset link may be invalid or expired. Request a new one to continue."
          : failure.message,
      );
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="space-y-6">
      <AuthPageHeading
        eyebrow="Account recovery"
        title="Choose a new password"
        description="Create a new password to secure your account."
      />
      {!email || !token ? (
        <div className="space-y-4">
          <AuthMessage tone="error">
            This reset link is incomplete. Request a new link to continue.
          </AuthMessage>
          <Link className="btn btn-primary w-full" to="/auth/forgot-password">
            Request a reset link
          </Link>
        </div>
      ) : (
        <>
          <p className="bg-base-200 text-base-content/70 rounded-box p-4 text-sm">
            Resetting the password for{" "}
            <span className="font-semibold">{email}</span>.
          </p>
          {requestError && (
            <AuthMessage tone="error">{requestError}</AuthMessage>
          )}
          <form className="space-y-4" onSubmit={handleSubmit} noValidate>
            <PasswordField
              label="New password"
              name="password"
              autoComplete="new-password"
              minLength={12}
              maxLength={128}
              required
              value={password}
              error={Boolean(fieldErrors.password)}
              helperText={fieldErrors.password ?? "Use 12 to 128 characters."}
              onChange={(event) => setPassword(event.target.value)}
            />
            <PasswordField
              label="Confirm new password"
              name="password_confirmation"
              autoComplete="new-password"
              required
              value={passwordConfirmation}
              error={Boolean(fieldErrors.password_confirmation)}
              helperText={fieldErrors.password_confirmation}
              onChange={(event) => setPasswordConfirmation(event.target.value)}
            />
            <Button className="w-full" type="submit" loading={isSubmitting}>
              Save new password
            </Button>
          </form>
        </>
      )}
    </div>
  );
};

export default ResetPasswordRoute;
