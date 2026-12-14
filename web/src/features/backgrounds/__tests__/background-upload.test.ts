import {
  completeBackgroundUpload,
  requestBackgroundUploadUrl,
  type BackgroundCompletion,
} from "@/features/backgrounds/services/background-api";
import { uploadBackgroundDraft } from "@/features/backgrounds/services/background-upload";
import { useBackgroundStore } from "@/features/backgrounds/stores/background-store";
import { useBackgroundUploadStore } from "@/features/backgrounds/stores/background-upload-store";

const mocks = vi.hoisted(() => ({
  completeBackgroundUpload: vi.fn(),
  requestBackgroundUploadUrl: vi.fn(),
}));

vi.mock("@/features/backgrounds/services/background-api", () => mocks);

class MockXMLHttpRequest {
  static instances: MockXMLHttpRequest[] = [];

  status = 200;
  timeout = 0;
  upload = {
    onprogress: null as ((event: ProgressEvent) => void) | null,
  };
  onload: (() => void) | null = null;
  onerror: (() => void) | null = null;
  ontimeout: (() => void) | null = null;
  onabort: (() => void) | null = null;
  open = vi.fn();
  setRequestHeader = vi.fn();
  send = vi.fn(() => this.onload?.());
  abort = vi.fn();

  constructor() {
    MockXMLHttpRequest.instances.push(this);
  }
}

const completion: BackgroundCompletion = {
  asset: {
    id: "asset-id",
    title: "Background",
    mediaType: "image",
    contentType: "image/png",
    sizeBytes: 5,
    createdAt: "2026-12-14T15:00:00.000Z",
    updatedAt: "2026-12-14T15:00:00.000Z",
    deletedAt: null,
  },
  previewUrl: "https://example.test/preview",
  expiresAt: "2026-12-14T15:10:00.000Z",
};

describe("background upload retries", () => {
  beforeEach(() => {
    vi.resetAllMocks();
    vi.stubGlobal(
      "XMLHttpRequest",
      MockXMLHttpRequest as unknown as typeof XMLHttpRequest,
    );
    MockXMLHttpRequest.instances = [];
    useBackgroundStore.getState().reset();
    useBackgroundUploadStore.getState().reset();
    useBackgroundUploadStore.getState().setDraft({
      assetId: "asset-id",
      uploadAttemptId: null,
      file: new File(["image"], "background.png", { type: "image/png" }),
      title: "Background",
      createdAt: Date.parse("2026-12-14T15:00:00.000Z"),
      contentType: "image/png",
      sizeBytes: 5,
      validationError: null,
    });
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("retries completion before requesting another upload URL after an uncertain response", async () => {
    vi.mocked(requestBackgroundUploadUrl).mockResolvedValueOnce({
      uploadUrl: "https://example.test/upload",
      uploadAttemptId: "attempt-id",
      expiresAt: "2026-12-14T15:10:00.000Z",
    });
    vi.mocked(completeBackgroundUpload)
      .mockRejectedValueOnce(new Error("The completion response was lost."))
      .mockResolvedValueOnce(completion);

    await uploadBackgroundDraft();
    expect(useBackgroundUploadStore.getState().draft?.uploadAttemptId).toBe(
      "attempt-id",
    );
    await uploadBackgroundDraft();

    expect(requestBackgroundUploadUrl).toHaveBeenCalledTimes(1);
    expect(MockXMLHttpRequest.instances).toHaveLength(1);
    expect(completeBackgroundUpload).toHaveBeenCalledTimes(2);
    expect(completeBackgroundUpload).toHaveBeenNthCalledWith(
      2,
      "asset-id",
      expect.objectContaining({ uploadAttemptId: "attempt-id" }),
    );
    expect(useBackgroundStore.getState().assets).toHaveLength(1);
    expect(useBackgroundUploadStore.getState().draft).toBeNull();
  });

  it("allows retry with a fresh upload URL when the attempt is missing", async () => {
    vi.mocked(requestBackgroundUploadUrl)
      .mockResolvedValueOnce({
        uploadUrl: "https://example.test/upload",
        uploadAttemptId: "expired-attempt-id",
        expiresAt: "2026-12-14T15:10:00.000Z",
      })
      .mockResolvedValueOnce({
        uploadUrl: "https://example.test/upload-again",
        uploadAttemptId: "fresh-attempt-id",
        expiresAt: "2026-12-14T15:10:00.000Z",
      });
    vi.mocked(completeBackgroundUpload)
      .mockRejectedValueOnce(
        Object.assign(new Error("Upload attempt not found."), {
          isAxiosError: true,
          response: { status: 404 },
        }),
      )
      .mockResolvedValueOnce(completion);

    await uploadBackgroundDraft();

    expect(useBackgroundUploadStore.getState().retryable).toBe(true);
    expect(
      useBackgroundUploadStore.getState().draft?.uploadAttemptId,
    ).toBeNull();

    await uploadBackgroundDraft();

    expect(requestBackgroundUploadUrl).toHaveBeenCalledTimes(2);
    expect(MockXMLHttpRequest.instances).toHaveLength(2);
    expect(completeBackgroundUpload).toHaveBeenLastCalledWith(
      "asset-id",
      expect.objectContaining({ uploadAttemptId: "fresh-attempt-id" }),
    );
    expect(useBackgroundUploadStore.getState().draft).toBeNull();
  });
});
