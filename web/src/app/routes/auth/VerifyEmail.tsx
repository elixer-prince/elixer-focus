import { Button, Input } from "@/components/ui";
import AuthMessage from "@/features/auth/components/AuthMessage";
import AuthPageHeading from "@/features/auth/components/AuthPageHeading";
import { useAuth } from "@/features/auth/hooks/useAuth";
import {
  getAuthRequestError,
  isValidEmail,
} from "@/features/auth/utils/auth-errors";
import { type FormEvent, useEffect, useState } from "react";
import { Link, useLocation, useNavigate } from "react-router";

interface VerifyEmailRouteState {
  email?: string;
}

const VerifyEmailRoute = () => {
  const location = useLocation();
  const navigate = useNavigate();
  const routeState = location.state as VerifyEmailRouteState | null;
  const initialQuery = new URLSearchParams(location.search);
  const [email, setEmail] = useState(
    () => routeState?.email ?? initialQuery.get("email") ?? "",
  );
  const [emailError, setEmailError] = useState<string | null>(null);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [requestError, setRequestError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const { resendVerification } = useAuth();

  useEffect(() => {
    if (new URLSearchParams(location.search).has("email")) {
      navigate(
        { pathname: location.pathname, hash: location.hash },
        { replace: true, state: location.state },
      );
    }
  }, [
    location.hash,
    location.pathname,
    location.search,
    location.state,
    navigate,
  ]);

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
      await resendVerification(email);
      setStatusMessage(
        "If an account needs verification, a new link will be sent.",
      );
    } catch (error) {
      setRequestError(
        getAuthRequestError(
          error,
          "We could not send a new link. Please try again.",
        ).message,
      );
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="space-y-6">
      <AuthPageHeading
        eyebrow="Check your inbox"
        title="Verify your email"
        description="Use the link in your email to verify your address. You will sign in separately after verification."
      />
      <div className="bg-base-200 border-base-content/10 rounded-box space-y-2 border p-4">
        <p className="font-semibold">Your next steps</p>
        <ol className="text-base-content/70 list-inside list-decimal space-y-1 text-sm">
          <li>Open the verification email.</li>
          <li>Follow its secure link, then return here to sign in.</li>
        </ol>
      </div>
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
        <Button
          className="w-full"
          type="submit"
          loading={isSubmitting}
          color="outline"
        >
          {requestError ? "Try again" : "Resend verification email"}
        </Button>
      </form>
      <p className="text-center text-sm">
        Already verified?{" "}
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

export default VerifyEmailRoute;
