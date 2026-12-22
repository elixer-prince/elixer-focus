import {
  useEffect,
  useRef,
  useState,
  type ChangeEvent,
  type FormEvent,
} from "react";
import { Link } from "react-router";

import { Button } from "@/components/ui";
import useConfirm from "@/components/confirm/useConfirm";
import { useAuth } from "@/features/auth/hooks/useAuth";
import { deleteBackgroundAsset } from "@/features/backgrounds/services/background-api";
import { validateBackgroundFile } from "@/features/backgrounds/services/background-validation";
import { uploadBackgroundDraft } from "@/features/backgrounds/services/background-upload";
import { useBackgroundStore } from "@/features/backgrounds/stores/background-store";
import { useBackgroundUploadStore } from "@/features/backgrounds/stores/background-upload-store";
import { requestSyncNow } from "@/features/sync/services/sync-coordinator";
import { useSyncStore } from "@/features/sync/stores/sync-store";

const MAX_BACKGROUND_ASSETS = 10;

const CustomBackgroundsSection = () => {
  const { sessionStatus } = useAuth();
  const confirm = useConfirm();
  const {
    assets,
    activeBackgroundId,
    backgroundSyncInitialized,
    previewBackgroundId,
    assetErrorId,
    assetError,
    updateTitle,
    removeAsset,
    setActiveBackground,
    setPreviewBackground,
    clearAssetError,
  } = useBackgroundStore();
  const {
    draft,
    phase,
    error: uploadError,
    retryable,
    setDraft,
    setTitle,
    setValidationError,
    reset: resetUpload,
  } = useBackgroundUploadStore();
  const [editingId, setEditingId] = useState<string | null>(null);
  const [titleDraft, setTitleDraft] = useState("");
  const [titleError, setTitleError] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [isValidatingFile, setIsValidatingFile] = useState(false);
  const [isOnline, setIsOnline] = useState(
    () => typeof navigator === "undefined" || navigator.onLine,
  );
  const validationGeneration = useRef(0);
  const clockOffsetMs = useSyncStore((state) => state.clockOffsetMs);
  const syncError = useSyncStore((state) => state.lastError);
  const hasPendingBackgroundChanges = useSyncStore((state) =>
    state.outbox.some(
      (item) =>
        item.feature === "backgroundAssets" ||
        item.feature === "backgroundSettings",
    ),
  );
  const isSignedIn = sessionStatus === "authenticated";
  const isReady = isSignedIn && backgroundSyncInitialized;
  const isWorking = phase !== "idle";
  const draftTitleLength = draft ? Array.from(draft.title.trim()).length : 0;
  const draftTitleError =
    titleError ??
    (draftTitleLength > 100 ? "Titles must be 100 characters or fewer." : null);

  useEffect(() => {
    const updateConnection = () => setIsOnline(navigator.onLine);
    window.addEventListener("online", updateConnection);
    window.addEventListener("offline", updateConnection);
    return () => {
      window.removeEventListener("online", updateConnection);
      window.removeEventListener("offline", updateConnection);
    };
  }, []);

  useEffect(
    () => () => {
      setPreviewBackground(null);
    },
    [setPreviewBackground],
  );

  const handleFileChange = async (event: ChangeEvent<HTMLInputElement>) => {
    const input = event.currentTarget;
    const file = input.files?.[0];
    input.value = "";
    if (!file) return;

    const generation = ++validationGeneration.current;
    setIsValidatingFile(true);
    let validationError: string | null;
    try {
      validationError = await validateBackgroundFile(file);
    } finally {
      if (generation === validationGeneration.current)
        setIsValidatingFile(false);
    }
    if (generation !== validationGeneration.current) return;
    const title = Array.from(file.name.replace(/\.[^.]+$/, ""))
      .slice(0, 100)
      .join("");

    setDraft({
      assetId: crypto.randomUUID(),
      uploadAttemptId: null,
      file,
      title,
      createdAt: Date.now(),
      contentType: file.type,
      sizeBytes: file.size,
      validationError: null,
    });
    setValidationError(validationError);
  };

  const handleUpload = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!draft || !isOnline || isWorking || isValidatingFile) return;
    if (Array.from(draft.title.trim()).length > 100) {
      setTitleError("Titles must be 100 characters or fewer.");
      return;
    }
    if (!draft.title.trim()) {
      setTitleError("Add a title for this background.");
      return;
    }
    setTitleError(null);

    await uploadBackgroundDraft();
  };

  const saveTitle = (id: string) => {
    const title = titleDraft.trim();
    if (!title || Array.from(title).length > 100) return;
    updateTitle(id, title);
    setEditingId(null);
    setTitleDraft("");
    setTitleError(null);
  };

  const removeBackground = async (id: string, title: string) => {
    const accepted = await confirm({
      title: "Remove this background?",
      message: `“${title}” will be removed from your collection and all signed in browsers.`,
      confirmLabel: "Remove background",
    });
    if (!accepted) return;
    if (!isOnline) {
      setActionError("Connect to the internet before removing a background.");
      return;
    }

    setActionError(null);
    const now = new Date(Date.now() + clockOffsetMs).toISOString();
    try {
      await deleteBackgroundAsset(id, { updatedAt: now, deletedAt: now });
      if (activeBackgroundId === id) setActiveBackground(null);
      removeAsset(id);
    } catch {
      setActionError(
        "The background could not be removed. It is still saved. Try again.",
      );
    }
  };

  const togglePreview = (id: string) => {
    if (previewBackgroundId === id) {
      setPreviewBackground(null);
      clearAssetError();
      setActionError(null);
      return;
    }

    if (!isOnline) {
      setActionError("Connect to the internet before previewing a background.");
      return;
    }
    clearAssetError();
    setActionError(null);
    setPreviewBackground(id);
  };

  const applyBackground = (id: string | null) => {
    setActiveBackground(id);
    setPreviewBackground(null);
    clearAssetError();
  };

  const openTitleEditor = (id: string, title: string) => {
    setEditingId(id);
    setTitleDraft(title);
  };

  return (
    <section
      aria-labelledby="custom-backgrounds-heading"
      className="border-base-300 bg-base-100 rounded-box mt-10 border p-5 shadow-sm sm:p-7"
    >
      <header className="mb-6 flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
        <div className="max-w-2xl">
          <h2
            className="text-base-content text-xl font-semibold tracking-tight"
            id="custom-backgrounds-heading"
          >
            Custom backgrounds
          </h2>
          <p className="text-base-content/70 mt-1 text-sm sm:text-base">
            Add a private image or short video, then preview it across your app
            before applying it to your account.
          </p>
        </div>
        {isReady && (
          <span className="badge badge-outline whitespace-nowrap">
            {assets.length} of {MAX_BACKGROUND_ASSETS} saved
          </span>
        )}
      </header>

      {sessionStatus === "checking" ? (
        <p className="text-base-content/70 py-5" role="status">
          Checking your account…
        </p>
      ) : !isSignedIn ? (
        <div className="border-base-300 bg-base-200 rounded-box flex flex-col gap-4 border border-dashed p-5 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h3 className="font-semibold">Save a background to your account</h3>
            <p className="text-base-content/70 mt-1 text-sm">
              Sign in to upload private images and videos that follow you across
              browsers. Your built in themes remain available without an
              account.
            </p>
          </div>
          <Link className="btn btn-primary min-h-11 shrink-0" to="/auth/login">
            Sign in
          </Link>
        </div>
      ) : !backgroundSyncInitialized ? (
        <div className="space-y-4 py-5">
          <p className="text-base-content/70" role="status">
            Loading your saved backgrounds…
          </p>
          {syncError && (
            <div className="alert alert-error" role="alert">
              <p>Your saved backgrounds could not be synchronized.</p>
              <Button className="min-h-11" onClick={requestSyncNow}>
                Try again
              </Button>
            </div>
          )}
        </div>
      ) : (
        <div className="space-y-7">
          <form
            aria-label="Add a custom background"
            className="border-base-300 bg-base-200 rounded-box grid gap-5 border p-5 lg:grid-cols-[minmax(0,1fr)_minmax(16rem,0.65fr)]"
            onSubmit={handleUpload}
          >
            <div className="space-y-4">
              <div>
                <h3 className="font-semibold">Add an image or short video</h3>
                <p className="text-base-content/70 mt-1 text-sm">
                  JPEG, PNG, or WebP up to 10 MiB and 40 megapixels. MP4 or WebM
                  up to 50 MiB and 60 seconds.
                </p>
              </div>
              <div>
                <label
                  className="label-text mb-2 block font-medium"
                  htmlFor="background-file"
                >
                  Choose a file
                </label>
                <input
                  accept=".jpg,.jpeg,.png,.webp,.mp4,.webm,image/jpeg,image/png,image/webp,video/mp4,video/webm"
                  className="file-input file-input-bordered w-full"
                  aria-describedby={
                    draft?.validationError ? "background-file-error" : undefined
                  }
                  aria-invalid={Boolean(draft?.validationError)}
                  disabled={
                    !isOnline ||
                    assets.length >= MAX_BACKGROUND_ASSETS ||
                    isWorking ||
                    isValidatingFile
                  }
                  id="background-file"
                  onChange={handleFileChange}
                  type="file"
                />
              </div>
              {isValidatingFile && (
                <p className="text-base-content/70 text-sm" role="status">
                  Checking the selected file…
                </p>
              )}
              {draft && (
                <div>
                  <label
                    className="label-text mb-2 block font-medium"
                    htmlFor="background-title"
                  >
                    Background title
                  </label>
                  <input
                    className="input input-bordered w-full"
                    aria-describedby={
                      draftTitleError ? "background-title-error" : undefined
                    }
                    aria-invalid={Boolean(draftTitleError)}
                    disabled={isWorking}
                    id="background-title"
                    maxLength={200}
                    onChange={(event) => {
                      setTitle(event.target.value);
                      setTitleError(null);
                    }}
                    required
                    value={draft.title}
                  />
                </div>
              )}
              {draft && (
                <p className="text-base-content/70 text-sm">
                  Selected: {draft.file.name} ·{" "}
                  {formatFileSize(draft.sizeBytes)}
                </p>
              )}
              {draftTitleError && (
                <p
                  className="text-error text-sm"
                  id="background-title-error"
                  role="alert"
                >
                  {draftTitleError}
                </p>
              )}
            </div>

            <div className="border-base-300 bg-base-100 rounded-box flex flex-col justify-between gap-4 border p-4">
              <p className="text-base-content/70 text-sm">
                Files upload directly to private storage. Your selected file and
                title stay in this tab only until the upload completes or you
                sign out.
              </p>
              <div className="flex flex-wrap gap-3">
                <Button
                  className="min-h-11"
                  disabled={
                    !isOnline ||
                    !draft ||
                    Boolean(draft.validationError) ||
                    !draft.title.trim() ||
                    draftTitleLength > 100 ||
                    assets.length >= MAX_BACKGROUND_ASSETS ||
                    isWorking ||
                    isValidatingFile
                  }
                  loading={isWorking}
                  type="submit"
                >
                  {retryable ? "Retry upload" : "Upload background"}
                </Button>
                {draft && !isWorking && !isValidatingFile && (
                  <Button
                    className="min-h-11"
                    color="ghost"
                    onClick={() => resetUpload()}
                  >
                    Discard file
                  </Button>
                )}
              </div>
            </div>
          </form>

          {draft?.validationError && (
            <p
              className="alert alert-error"
              id="background-file-error"
              role="alert"
            >
              {draft.validationError}
            </p>
          )}
          {uploadError && !draft?.validationError && (
            <p className="alert alert-error" role="alert">
              {uploadError}
            </p>
          )}
          {assetError && (
            <p className="alert alert-error" role="alert">
              {assetErrorId
                ? `${assets.find((asset) => asset.id === assetErrorId)?.title ?? "Background"}: ${assetError}`
                : assetError}
            </p>
          )}
          {actionError && (
            <p className="alert alert-error" role="alert">
              {actionError}
            </p>
          )}
          {syncError && hasPendingBackgroundChanges && (
            <p className="alert alert-warning" role="status">
              Your background changes are saved on this device but have not
              reached your account yet. They will retry when sync is available.
            </p>
          )}
          {!isOnline && (
            <p className="text-base-content/70 text-sm" role="status">
              You are offline. Saved titles and background choices can still
              sync when you reconnect.
            </p>
          )}

          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h3 className="font-semibold">Your collection</h3>
              <p className="text-base-content/70 mt-1 text-sm">
                Previews are temporary. Apply a choice to sync it to your
                account.
              </p>
            </div>
            <Button
              className="min-h-11"
              color="outline"
              disabled={!activeBackgroundId}
              onClick={() => applyBackground(null)}
            >
              Use built in theme
            </Button>
          </div>

          {assets.length === 0 ? (
            <div
              className="border-base-300 bg-base-200 rounded-box border border-dashed p-6 text-center"
              role="status"
            >
              <h4 className="font-semibold">Your collection is ready</h4>
              <p className="text-base-content/70 mt-1 text-sm">
                Add your first background above. It will appear here after the
                server verifies the file.
              </p>
            </div>
          ) : (
            <ul
              aria-label="Saved custom backgrounds"
              className="grid gap-4 md:grid-cols-2"
            >
              {assets.map((asset) => (
                <li
                  className="border-base-300 bg-base-100 rounded-box flex min-w-0 flex-col gap-4 border p-5"
                  key={asset.id}
                >
                  <div className="flex items-start justify-between gap-4">
                    <div className="min-w-0">
                      {editingId === asset.id ? (
                        <div>
                          <label
                            className="label-text mb-2 block font-medium"
                            htmlFor={`background-title-${asset.id}`}
                          >
                            Background title
                          </label>
                          <input
                            autoFocus
                            className="input input-bordered w-full"
                            aria-describedby={
                              !titleDraft.trim() ||
                              Array.from(titleDraft).length > 100
                                ? `background-title-edit-error-${asset.id}`
                                : undefined
                            }
                            aria-invalid={
                              !titleDraft.trim() ||
                              Array.from(titleDraft).length > 100
                            }
                            id={`background-title-${asset.id}`}
                            maxLength={200}
                            onChange={(event) =>
                              setTitleDraft(event.target.value)
                            }
                            value={titleDraft}
                          />
                          {(!titleDraft.trim() ||
                            Array.from(titleDraft).length > 100) && (
                            <p
                              className="text-error mt-1 text-sm"
                              id={`background-title-edit-error-${asset.id}`}
                              role="alert"
                            >
                              {!titleDraft.trim()
                                ? "Add a title for this background."
                                : "Titles must be 100 characters or fewer."}
                            </p>
                          )}
                        </div>
                      ) : (
                        <h4 className="truncate font-semibold">
                          {asset.title}
                        </h4>
                      )}
                      <p className="text-base-content/70 mt-1 text-sm">
                        {asset.mediaType === "image" ? "Image" : "Video"} ·{" "}
                        {formatFileSize(asset.sizeBytes)}
                      </p>
                    </div>
                    {activeBackgroundId === asset.id && (
                      <span className="badge badge-primary shrink-0">
                        In use
                      </span>
                    )}
                  </div>

                  {previewBackgroundId === asset.id && (
                    <p className="text-base-content/70 text-sm" role="status">
                      Previewing across your app. This has not changed your
                      saved choice.
                    </p>
                  )}

                  <div className="mt-auto flex flex-wrap gap-2">
                    {editingId === asset.id ? (
                      <>
                        <Button
                          className="min-h-11"
                          disabled={
                            !titleDraft.trim() ||
                            Array.from(titleDraft).length > 100
                          }
                          onClick={() => saveTitle(asset.id)}
                        >
                          Save title
                        </Button>
                        <Button
                          className="min-h-11"
                          color="ghost"
                          onClick={() => setEditingId(null)}
                        >
                          Cancel edit
                        </Button>
                      </>
                    ) : (
                      <>
                        <Button
                          className="min-h-11"
                          color="outline"
                          disabled={
                            !isOnline && previewBackgroundId !== asset.id
                          }
                          onClick={() => togglePreview(asset.id)}
                        >
                          {previewBackgroundId === asset.id
                            ? "Cancel preview"
                            : "Preview"}
                        </Button>
                        <Button
                          className="min-h-11"
                          color="ghost"
                          disabled={isWorking}
                          onClick={() => openTitleEditor(asset.id, asset.title)}
                        >
                          Edit title
                        </Button>
                        <Button
                          className="min-h-11"
                          color="ghost"
                          disabled={!isOnline || isWorking}
                          onClick={() =>
                            void removeBackground(asset.id, asset.title)
                          }
                        >
                          Remove
                        </Button>
                        {previewBackgroundId === asset.id && (
                          <Button
                            className="min-h-11"
                            disabled={assetErrorId === asset.id}
                            onClick={() => applyBackground(asset.id)}
                          >
                            Apply
                          </Button>
                        )}
                      </>
                    )}
                  </div>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}
    </section>
  );
};

const formatFileSize = (bytes: number): string => {
  if (bytes < 1_000_000) return `${Math.max(1, Math.round(bytes / 1000))} KB`;
  return `${(bytes / 1_000_000).toFixed(1)} MB`;
};

export default CustomBackgroundsSection;
