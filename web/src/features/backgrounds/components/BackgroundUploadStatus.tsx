import { useBackgroundUploadStore } from "@/features/backgrounds/stores/background-upload-store";

const BackgroundUploadStatus = () => {
  const { phase, progress } = useBackgroundUploadStore();

  if (phase === "idle") return null;

  const message =
    phase === "verifying"
      ? "Checking your background…"
      : `Uploading background, ${progress}% complete`;

  return (
    <div className="border-base-300 bg-base-100 text-base-content rounded-box fixed top-4 right-4 left-4 z-[60] mx-auto max-w-sm border p-4 shadow-lg sm:right-6 sm:left-auto">
      <div
        aria-live="polite"
        aria-atomic="true"
        className="text-sm font-medium"
        role="status"
      >
        {message}
      </div>
      {phase === "uploading" && (
        <progress
          aria-label="Background upload progress"
          className="progress progress-primary mt-3 w-full"
          max={100}
          value={progress}
        />
      )}
    </div>
  );
};

export default BackgroundUploadStatus;
