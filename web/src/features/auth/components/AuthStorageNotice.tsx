import { Button } from "@/components/ui";
import { useAuth } from "@/features/auth/hooks/useAuth";

const AuthStorageNotice = () => {
  const { storageWarning, dismissStorageWarning } = useAuth();
  if (!storageWarning) return null;

  return (
    <div
      className="alert alert-warning mx-auto mb-4 flex max-w-5xl items-center justify-between gap-4"
      role="status"
      aria-live="polite"
    >
      <p>
        This browser cannot save your session. You will need to sign in again
        after reloading this tab.
      </p>
      <Button
        color="ghost"
        size="md"
        aria-label="Dismiss session storage warning"
        onClick={dismissStorageWarning}
      >
        Dismiss
      </Button>
    </div>
  );
};

export default AuthStorageNotice;
