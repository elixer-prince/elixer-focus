import axios from "axios";

import {
  completeBackgroundUpload,
  requestBackgroundUploadUrl,
} from "@/features/backgrounds/services/background-api";
import { useBackgroundStore } from "@/features/backgrounds/stores/background-store";
import { useBackgroundUploadStore } from "@/features/backgrounds/stores/background-upload-store";
import { useSyncStore } from "@/features/sync/stores/sync-store";

class BackgroundUploadError extends Error {
  readonly retryable: boolean;

  constructor(message: string, retryable: boolean) {
    super(message);
    this.retryable = retryable;
  }
}

let uploadGeneration = 0;
let activeRequest: { generation: number; xhr: XMLHttpRequest } | null = null;

export const cancelBackgroundUpload = () => {
  uploadGeneration += 1;
  activeRequest?.xhr.abort();
  activeRequest = null;
  useBackgroundUploadStore.getState().reset();
};

export const uploadBackgroundDraft = async (): Promise<void> => {
  const draft = useBackgroundUploadStore.getState().draft;
  if (!draft || draft.validationError) return;

  const generation = uploadGeneration;
  const isCurrent = () => generation === uploadGeneration;
  const completeDraft = async (uploadAttemptId: string): Promise<void> => {
    useBackgroundUploadStore.getState().setPhase("verifying");
    const clockOffsetMs = useSyncStore.getState().clockOffsetMs;
    const updatedAt = new Date(Date.now() + clockOffsetMs).toISOString();
    const createdAt = new Date(draft.createdAt + clockOffsetMs).toISOString();
    const result = await completeBackgroundUpload(draft.assetId, {
      uploadAttemptId,
      title: draft.title.trim(),
      createdAt,
      updatedAt,
    });

    if (!isCurrent()) return;

    const { deletedAt: _deletedAt, ...asset } = result.asset;
    useBackgroundStore.getState().addAsset({
      ...asset,
      createdAt: Date.parse(result.asset.createdAt) - clockOffsetMs,
      updatedAt: Date.parse(result.asset.updatedAt) - clockOffsetMs,
    });
    useBackgroundUploadStore.getState().reset();
  };

  try {
    if (draft.uploadAttemptId) {
      try {
        await completeDraft(draft.uploadAttemptId);
        return;
      } catch (error) {
        if (!isCurrent()) return;
        if (!isMissingUploadAttempt(error)) throw error;
        useBackgroundUploadStore.getState().setUploadAttemptId(null);
      }
    }

    useBackgroundUploadStore.getState().setPhase("uploading");
    const upload = await requestBackgroundUploadUrl({
      assetId: draft.assetId,
      contentType: draft.contentType,
      sizeBytes: draft.sizeBytes,
    });

    if (!isCurrent()) return;

    await transferFile(upload.uploadUrl, draft.file, generation, (progress) =>
      useBackgroundUploadStore.getState().setProgress(progress),
    );

    if (!isCurrent()) return;

    useBackgroundUploadStore
      .getState()
      .setUploadAttemptId(upload.uploadAttemptId);
    try {
      await completeDraft(upload.uploadAttemptId);
    } catch (error) {
      if (!isCurrent()) return;
      if (!isMissingUploadAttempt(error)) throw error;
      useBackgroundUploadStore.getState().setUploadAttemptId(null);
      useBackgroundUploadStore
        .getState()
        .setError(toUploadError(error).message, true);
    }
  } catch (error) {
    if (!isCurrent() || !useBackgroundUploadStore.getState().draft) return;
    const failure = toUploadError(error);
    if (axios.isAxiosError(error) && error.response?.status === 422) {
      useBackgroundUploadStore.getState().setValidationError(failure.message);
      return;
    }
    useBackgroundUploadStore
      .getState()
      .setError(failure.message, failure.retryable);
  } finally {
    if (activeRequest?.generation === generation) activeRequest = null;
  }
};

const isMissingUploadAttempt = (error: unknown): boolean =>
  axios.isAxiosError(error) && error.response?.status === 404;

const transferFile = (
  uploadUrl: string,
  file: File,
  generation: number,
  onProgress: (progress: number) => void,
): Promise<void> =>
  new Promise((resolve, reject) => {
    const request = new XMLHttpRequest();
    activeRequest = { generation, xhr: request };
    request.open("PUT", uploadUrl);
    request.setRequestHeader("Content-Type", file.type);
    request.timeout = 120_000;
    request.upload.onprogress = (event) => {
      if (event.lengthComputable) {
        onProgress(Math.round((event.loaded / event.total) * 100));
      }
    };
    request.onload = () => {
      if (request.status >= 200 && request.status < 300) {
        onProgress(100);
        resolve();
        return;
      }

      reject(
        new BackgroundUploadError(
          request.status === 403
            ? "The upload link expired. Retry to get a fresh link."
            : `The file transfer failed (${request.status}).`,
          request.status === 403 || request.status >= 500,
        ),
      );
    };
    request.onerror = () =>
      reject(
        new BackgroundUploadError("The network interrupted the upload.", true),
      );
    request.ontimeout = () =>
      reject(
        new BackgroundUploadError(
          "The upload timed out. Retry to continue.",
          true,
        ),
      );
    request.onabort = () =>
      reject(new BackgroundUploadError("The upload was cancelled.", false));
    request.send(file);
  });

const toUploadError = (error: unknown): BackgroundUploadError => {
  if (error instanceof BackgroundUploadError) return error;

  if (axios.isAxiosError(error)) {
    const status = error.response?.status;
    const responseData = error.response?.data;
    const errors =
      typeof responseData === "object" &&
      responseData !== null &&
      "errors" in responseData
        ? responseData.errors
        : null;
    const validationMessage =
      typeof errors === "object" && errors !== null
        ? Object.values(errors as Record<string, unknown>)
            .flatMap((value) => (Array.isArray(value) ? value : [value]))
            .find((value): value is string => typeof value === "string")
        : undefined;
    const message =
      validationMessage ??
      (typeof responseData === "object" &&
      responseData !== null &&
      "message" in responseData &&
      typeof responseData.message === "string"
        ? responseData.message
        : status === undefined
          ? "The network interrupted the upload."
          : "The upload could not be completed.");
    return new BackgroundUploadError(
      message,
      status === undefined || status === 408 || status === 429 || status >= 500,
    );
  }

  return new BackgroundUploadError("The upload could not be completed.", true);
};
