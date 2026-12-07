import axiosClient from "./axios-client";
import { postSync } from "./sync-api";

jest.mock("axios", () => ({
  __esModule: true,
  default: {
    isAxiosError: (error: unknown) =>
      Boolean((error as { isAxiosError?: boolean })?.isAxiosError),
  },
}));

jest.mock("./axios-client", () => ({
  __esModule: true,
  default: { post: jest.fn() },
}));

const mockedPost = axiosClient.post as jest.Mock;

const axiosErrorWithStatus = (status: number | undefined) => {
  const error: Record<string, unknown> = { isAxiosError: true };
  if (status !== undefined) {
    error.response = { status };
  }
  return error;
};

describe("postSync", () => {
  beforeEach(() => {
    mockedPost.mockReset();
  });

  it("returns the response data on a successful send", async () => {
    mockedPost.mockResolvedValue({
      data: {
        success: true,
        data: { serverVersion: 3, serverTime: "t", conflicts: [] },
      },
    });

    const result = await postSync({ lastSyncVersion: 0, tasks: [] });

    expect(result.serverVersion).toBe(3);
    expect(mockedPost).toHaveBeenCalledWith(
      "/sync",
      expect.objectContaining({ lastSyncVersion: 0 }),
      { skipGlobalErrorHandling: true },
    );
  });

  it("classifies a missing response as a network error", async () => {
    mockedPost.mockRejectedValue(axiosErrorWithStatus(undefined));

    await expect(postSync({ lastSyncVersion: 0 })).rejects.toMatchObject({
      subtype: "network",
    });
  });

  it("classifies a 401 as unauthorized", async () => {
    mockedPost.mockRejectedValue(axiosErrorWithStatus(401));

    await expect(postSync({ lastSyncVersion: 0 })).rejects.toMatchObject({
      subtype: "unauthorized",
    });
  });

  it("classifies a 429 as rate limited", async () => {
    mockedPost.mockRejectedValue(axiosErrorWithStatus(429));

    await expect(postSync({ lastSyncVersion: 0 })).rejects.toMatchObject({
      subtype: "rate_limited",
    });
  });

  it("classifies a 422 as a validation error", async () => {
    mockedPost.mockRejectedValue(axiosErrorWithStatus(422));

    await expect(postSync({ lastSyncVersion: 0 })).rejects.toMatchObject({
      subtype: "validation_error",
    });
  });

  it("classifies a 500 as a server error", async () => {
    mockedPost.mockRejectedValue(axiosErrorWithStatus(500));

    await expect(postSync({ lastSyncVersion: 0 })).rejects.toMatchObject({
      subtype: "server_error",
    });
  });

  it("classifies a non axio error as a network error", async () => {
    mockedPost.mockRejectedValue(new Error("boom"));

    await expect(postSync({ lastSyncVersion: 0 })).rejects.toMatchObject({
      subtype: "network",
    });
  });

  it("splits a large payload into chunk requests that carry chunkJson and chunkSha256", async () => {
    const big = "x".repeat(60 * 1024);
    const finalResponse = {
      serverVersion: 5,
      serverTime: "2026-12-06T00:00:00.000Z",
      conflicts: [],
      tasks: [],
    };
    mockedPost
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

    expect(mockedPost).toHaveBeenCalledTimes(2);
    const firstBody = mockedPost.mock.calls[0][1];
    expect(firstBody.chunkIndex).toBe(0);
    expect(firstBody.totalChunks).toBe(2);
    expect(typeof firstBody.chunkJson).toBe("string");
    expect(firstBody.chunkSha256).toHaveLength(64);
    expect(Object.keys(JSON.parse(firstBody.chunkJson))).toEqual([
      "journalEntries",
    ]);
    expect(result).toEqual(finalResponse);
  });
});
