import { Button, Input } from "@/components/ui";
import AuthMessage from "@/features/auth/components/AuthMessage";
import AuthPageHeading from "@/features/auth/components/AuthPageHeading";
import { useAuth } from "@/features/auth/hooks/useAuth";
import {
  getAuthRequestError,
  isValidEmail,
} from "@/features/auth/utils/auth-errors";
import { type FormEvent, useState } from "react";
import { Link, useLocation } from "react-router";

const ForgotPasswordRoute = () => {
  const location = useLocation();
  const { requestPasswordReset } = useAuth();
  const [email, setEmail] = useState("");
  const [emailError, setEmailError] = useState<string | null>(null);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [requestError, setRequestError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!isValidEmail(email)) {
      setEmailError("Enter a valid email address.");
      setRequestError(null);
      setStatusMessage(null);
      return;
    }

    setIsSubmitting(true);
    setEmailError(null);
    setRequestError(null);
    setStatusMessage(null);
    try {
      await requestPasswordReset(email);
      setStatusMessage(
        "If the address is eligible, a password reset link will be sent.",
      );
    } catch (error) {
      setRequestError(
        getAuthRequestError(
          error,
          "We could not request a reset link. Please try again.",
        ).message,
      );
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="space-y-6">
      <AuthPageHeading
        eyebrow="Account recovery"
        title="Reset your password"
        description="Enter the email address for your account. If it is eligible, we will send a secure reset link."
      />
      {statusMessage && (
        <AuthMessage tone="success">{statusMessage}</AuthMessage>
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
          error={Boolean(emailError)}
          helperText={emailError ?? undefined}
          onChange={(event) => {
            setEmail(event.target.value);
            setEmailError(null);
          }}
        />
        <Button className="w-full" type="submit" loading={isSubmitting}>
          {requestError ? "Try again" : "Send reset link"}
        </Button>
      </form>
      <p className="text-center text-sm">
        Remember your password?{" "}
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

export default ForgotPasswordRoute;
