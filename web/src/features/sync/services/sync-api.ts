import axios from "axios";

import axiosClient from "@/config/axios";
import type { ApiResponse } from "@/types/api";

import type { SyncErrorSubtype } from "@/features/sync/stores/sync-store";

import {
  SYNC_CHUNK_MAX_BYTES,
  buildSyncChunkBody,
  sha256Hex,
  splitSyncPayload,
  utf8ByteLength,
} from "@elixer-focus/shared/sync-chunk";

export type SyncEntity = Record<string, unknown>;

export type SyncConflict = {
  feature: string;
  entityId: string | null;
  serverUpdatedAt: string;
  clientUpdatedAt: string;
};

export type SyncResponse = {
  serverVersion: number;
  serverTime: string;
  conflicts: SyncConflict[];
} & Record<string, unknown>;

export type SyncRequest = {
  lastSyncVersion: number;
  backgroundInitialSync?: boolean;
  [feature: string]: unknown;
};

export class SyncApiError extends Error {
  subtype: SyncErrorSubtype;

  constructor(subtype: SyncErrorSubtype, message: string) {
    super(message);
    this.name = "SyncApiError";
    this.subtype = subtype;
  }
}

const classifyError = (error: unknown): SyncApiError => {
  if (axios.isAxiosError(error)) {
    const status = error.response?.status;

    if (status === undefined) {
      return new SyncApiError("network", "No network connection.");
    }
    if (status === 401) {
      return new SyncApiError("unauthorized", "Session expired.");
    }
    if (status === 429) {
      return new SyncApiError("rate_limited", "Too many sync requests.");
    }
    if (status === 422) {
      return new SyncApiError("validation_error", "Sync payload was rejected.");
    }
    if (status >= 500) {
      return new SyncApiError("server_error", "Server error during sync.");
    }
    return new SyncApiError("server_error", `Sync failed (${status}).`);
  }

  return new SyncApiError("network", "Sync failed unexpectedly.");
};

export const postSync = async (request: SyncRequest): Promise<SyncResponse> => {
  const { lastSyncVersion, backgroundInitialSync, ...features } = request;
  const metadata =
    backgroundInitialSync === undefined ? {} : { backgroundInitialSync };
  const serialized = JSON.stringify(features);

  if (utf8ByteLength(serialized) <= SYNC_CHUNK_MAX_BYTES) {
    return sendOnce({ lastSyncVersion, ...features, ...metadata });
  }

  const subsets = splitSyncPayload(features, SYNC_CHUNK_MAX_BYTES);
  const payloadSha256 = sha256Hex(serialized);
  const totalChunks = subsets.length;

  let response: SyncResponse | undefined;
  for (let chunkIndex = 0; chunkIndex < totalChunks; chunkIndex++) {
    response = await sendChunkWithRetry({
      ...buildSyncChunkBody(subsets[chunkIndex], {
        lastSyncVersion,
        chunkIndex,
        totalChunks,
        payloadSha256,
      }),
      ...metadata,
    });
  }

  return response as SyncResponse;
};

const CHUNK_MAX_RETRIES = 3;
const CHUNK_RETRY_DELAY_MS = 500;

const sendOnce = async (
  body: Record<string, unknown>,
): Promise<SyncResponse> => {
  try {
    const response = await axiosClient.post<ApiResponse<SyncResponse>>(
      "/sync",
      body,
      { skipGlobalErrorHandling: true },
    );

    return response.data.data;
  } catch (error) {
    throw classifyError(error);
  }
};

const isRetryableChunkError = (error: unknown): boolean =>
  error instanceof SyncApiError &&
  (error.subtype === "network" || error.subtype === "server_error");

const sendChunkWithRetry = async (
  body: Record<string, unknown>,
): Promise<SyncResponse> => {
  let lastError: unknown;

  for (let attempt = 0; attempt <= CHUNK_MAX_RETRIES; attempt++) {
    try {
      return await sendOnce(body);
    } catch (error) {
      lastError = error;
      if (!isRetryableChunkError(error) || attempt === CHUNK_MAX_RETRIES) break;
      await new Promise((resolve) => setTimeout(resolve, CHUNK_RETRY_DELAY_MS));
    }
  }

  throw lastError;
};
