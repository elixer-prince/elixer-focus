import { describe, it, expect, beforeEach, vi } from "vitest";

const mockAxiosPost = vi.hoisted(() => vi.fn());
vi.mock("@/config/axios", () => ({
  default: { post: mockAxiosPost },
}));

import { postSync, SyncApiError } from "@/features/sync/services/sync-api";

type AxiosLikeError = Error & {
  isAxiosError: boolean;
  response?: { status: number; data?: unknown };
};

const axiosError = (status?: number): AxiosLikeError => {
  const error = new Error("boom") as AxiosLikeError;
  error.isAxiosError = true;
  if (status !== undefined) {
    error.response = { status, data: {} };
  }
  return error;
};

beforeEach(() => {
  vi.clearAllMocks();
});

describe("postSync", () => {
  it("AC-5: unwraps the data envelope and posts to /sync with skipGlobalErrorHandling", async () => {
    const syncResponse = {
      serverVersion: 3,
      serverTime: "2026-12-06T00:00:00.000Z",
      conflicts: [],
      tasks: [],
    };
    mockAxiosPost.mockResolvedValue({
      data: { success: true, data: syncResponse },
    });

    const result = await postSync({ lastSyncVersion: 0 });

    expect(mockAxiosPost).toHaveBeenCalledWith(
      "/sync",
      { lastSyncVersion: 0 },
      { skipGlobalErrorHandling: true },
    );
    expect(result).toEqual(syncResponse);
  });

  it("keeps background initial reconciliation metadata outside the feature payload", async () => {
    mockAxiosPost.mockResolvedValue({
      data: {
        success: true,
        data: {
          serverVersion: 4,
          serverTime: "2026-12-06T00:00:00.000Z",
          conflicts: [],
        },
      },
    });

    await postSync({
      lastSyncVersion: 3,
      backgroundInitialSync: true,
      backgroundAssets: [],
    });

    expect(mockAxiosPost.mock.calls[0][1]).toEqual({
      lastSyncVersion: 3,
      backgroundAssets: [],
      backgroundInitialSync: true,
    });
  });

  it("AC-24: classifies a network error when there is no response", async () => {
    mockAxiosPost.mockRejectedValue(axiosError());

    await expect(postSync({ lastSyncVersion: 0 })).rejects.toMatchObject({
      subtype: "network",
    });
  });

  it("AC-9, AC-24: classifies 401 as unauthorized", async () => {
    mockAxiosPost.mockRejectedValue(axiosError(401));

    await expect(postSync({ lastSyncVersion: 0 })).rejects.toBeInstanceOf(
      SyncApiError,
    );
    await expect(postSync({ lastSyncVersion: 0 })).rejects.toMatchObject({
      subtype: "unauthorized",
    });
  });

  it("AC-24: classifies 429 as rate_limited", async () => {
    mockAxiosPost.mockRejectedValue(axiosError(429));

    await expect(postSync({ lastSyncVersion: 0 })).rejects.toMatchObject({
      subtype: "rate_limited",
    });
  });

  it("AC-24: classifies 422 as validation_error", async () => {
    mockAxiosPost.mockRejectedValue(axiosError(422));

    await expect(postSync({ lastSyncVersion: 0 })).rejects.toMatchObject({
      subtype: "validation_error",
    });
  });

  it("AC-24: classifies 500 as server_error", async () => {
    mockAxiosPost.mockRejectedValue(axiosError(500));

    await expect(postSync({ lastSyncVersion: 0 })).rejects.toMatchObject({
      subtype: "server_error",
    });
  });

  it("AC-24: classifies an unexpected non-axios failure as network", async () => {
    mockAxiosPost.mockRejectedValue(new Error("plain failure"));

    await expect(postSync({ lastSyncVersion: 0 })).rejects.toMatchObject({
      subtype: "network",
    });
  });
});

describe("postSync chunking (AC-16, AC-19)", () => {
  it("splits a payload over 100 KB into chunk requests and returns the final response", async () => {
    const big = "x".repeat(60 * 1024);
    const finalResponse = {
      serverVersion: 5,
      serverTime: "2026-12-06T00:00:00.000Z",
      conflicts: [],
      tasks: [],
    };
    mockAxiosPost
      .mockResolvedValueOnce({
        data: {
          success: true,
          data: { receivedChunks: 1, totalChunks: 2, complete: false },
        },
      })
      .mockResolvedValueOnce({ data: { success: true, data: finalResponse } });

    const result = await postSync({
      lastSyncVersion: 0,
      backgroundInitialSync: true,
      journalEntries: [{ content: big }],
      brainDumpThoughts: [{ content: big }],
    });

    expect(mockAxiosPost).toHaveBeenCalledTimes(2);
    const firstBody = mockAxiosPost.mock.calls[0][1];
    const secondBody = mockAxiosPost.mock.calls[1][1];
    expect(firstBody.chunkIndex).toBe(0);
    expect(firstBody.totalChunks).toBe(2);
    expect(firstBody.backgroundInitialSync).toBe(true);
    expect(firstBody.payloadSha256).toHaveLength(64);
    expect(typeof firstBody.chunkJson).toBe("string");
    expect(firstBody.chunkSha256).toHaveLength(64);
    expect(Object.keys(JSON.parse(firstBody.chunkJson))).toEqual([
      "journalEntries",
    ]);
    expect(secondBody.chunkIndex).toBe(1);
    expect(secondBody.backgroundInitialSync).toBe(true);
    expect(secondBody.payloadSha256).toBe(firstBody.payloadSha256);
    expect(result).toEqual(finalResponse);
  });

  it("retries a failed chunk individually before moving on", async () => {
    const big = "y".repeat(60 * 1024);
    const finalResponse = {
      serverVersion: 6,
      serverTime: "2026-12-06T00:00:00.000Z",
      conflicts: [],
      tasks: [],
    };
    mockAxiosPost
      .mockRejectedValueOnce(axiosError())
      .mockResolvedValueOnce({
        data: {
          success: true,
          data: { receivedChunks: 1, totalChunks: 2, complete: false },
        },
      })
      .mockResolvedValueOnce({ data: { success: true, data: finalResponse } });

    const result = await postSync({
      lastSyncVersion: 0,
      journalEntries: [{ content: big }],
      brainDumpThoughts: [{ content: big }],
    });

    expect(mockAxiosPost).toHaveBeenCalledTimes(3);
    expect(mockAxiosPost.mock.calls[1][1].chunkIndex).toBe(0);
    expect(mockAxiosPost.mock.calls[2][1].chunkIndex).toBe(1);
    expect(result).toEqual(finalResponse);
  });
});
