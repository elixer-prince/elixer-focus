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

const SignUpRoute = () => {
  const location = useLocation();
  const navigate = useNavigate();
  const routeState = location.state as { from?: unknown } | null;
  const { user, signup } = useAuth();
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [passwordConfirmation, setPasswordConfirmation] = useState("");
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [requestError, setRequestError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  useEffect(() => {
    if (user) navigate(getAuthReturnTo(location.state), { replace: true });
  }, [location.state, navigate, user]);

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const nextFieldErrors: Record<string, string> = {};
    if (!name.trim()) nextFieldErrors.name = "Enter your name.";
    else if (name.trim().length > 255)
      nextFieldErrors.name = "Use 255 characters or fewer.";
    if (!isValidEmail(email))
      nextFieldErrors.email = "Enter a valid email address.";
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
      await signup({
        name: name.trim(),
        email,
        password,
        password_confirmation: passwordConfirmation,
      });
      navigate("/auth/verify-email", {
        state: { email: email.trim().toLowerCase(), from: routeState?.from },
      });
    } catch (error) {
      const failure = getAuthRequestError(
        error,
        "We could not create your account. Please try again.",
      );
      setFieldErrors(failure.fieldErrors);
      setRequestError(failure.message);
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="space-y-6">
      <AuthPageHeading
        eyebrow="Get started"
        title="Create your account"
        description="An account is optional. Sign up to establish your identity for future account features."
      />
      {requestError && <AuthMessage tone="error">{requestError}</AuthMessage>}

      <form className="space-y-4" onSubmit={handleSubmit} noValidate>
        <Input
          label="Name"
          name="name"
          type="text"
          autoComplete="name"
          maxLength={255}
          required
          value={name}
          error={Boolean(fieldErrors.name)}
          helperText={fieldErrors.name}
          onChange={(event) => setName(event.target.value)}
        />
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
          label="Confirm password"
          name="password_confirmation"
          autoComplete="new-password"
          required
          value={passwordConfirmation}
          error={Boolean(fieldErrors.password_confirmation)}
          helperText={fieldErrors.password_confirmation}
          onChange={(event) => setPasswordConfirmation(event.target.value)}
        />
        <Button className="w-full" type="submit" loading={isSubmitting}>
          Create account
        </Button>
      </form>

      <p className="border-base-content/10 border-t pt-5 text-center text-sm">
        Already have an account?{" "}
        <Link
          className="link link-primary inline-flex min-h-11 items-center font-semibold"
          to="/auth/login"
          state={location.state}
        >
          Sign in
        </Link>
      </p>
    </div>
  );
};

export default SignUpRoute;
