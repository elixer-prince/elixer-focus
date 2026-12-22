import { validateBackgroundFile } from "@/features/backgrounds/services/background-validation";

describe("validateBackgroundFile", () => {
  afterEach(() => {
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  });

  it("rejects unsupported media types before attempting to decode", async () => {
    const decode = vi.fn();
    vi.stubGlobal("createImageBitmap", decode);
    const file = new File(["document"], "notes.pdf", {
      type: "application/pdf",
    });

    await expect(validateBackgroundFile(file)).resolves.toBe(
      "Choose a JPEG, PNG, WebP, MP4, or WebM file.",
    );
    expect(decode).not.toHaveBeenCalled();
  });

  it("rejects images larger than 10 MiB", async () => {
    const file = new File([new Uint8Array(10_485_761)], "large.png", {
      type: "image/png",
    });

    await expect(validateBackgroundFile(file)).resolves.toBe(
      "Images must be no larger than 10 MiB.",
    );
  });

  it("rejects images larger than 40 megapixels", async () => {
    const close = vi.fn();
    vi.stubGlobal(
      "createImageBitmap",
      vi.fn().mockResolvedValue({ width: 8000, height: 5001, close }),
    );
    const file = new File(["image"], "large.png", { type: "image/png" });

    await expect(validateBackgroundFile(file)).resolves.toBe(
      "Images must be no larger than 40 megapixels.",
    );
    expect(close).toHaveBeenCalledOnce();
  });

  it("accepts a decodable image within the limits", async () => {
    vi.stubGlobal(
      "createImageBitmap",
      vi.fn().mockResolvedValue({ width: 1200, height: 800, close: vi.fn() }),
    );
    const file = new File(["image"], "landscape.webp", { type: "image/webp" });

    await expect(validateBackgroundFile(file)).resolves.toBeNull();
  });

  it("explains when a browser cannot decode an image", async () => {
    vi.stubGlobal("createImageBitmap", vi.fn().mockRejectedValue(new Error()));
    const file = new File(["not an image"], "broken.png", {
      type: "image/png",
    });

    await expect(validateBackgroundFile(file)).resolves.toBe(
      "This image could not be decoded. Choose a valid JPEG, PNG, or WebP file.",
    );
  });

  it("rejects videos longer than 60 seconds using browser metadata", async () => {
    const revokeObjectURL = vi.fn();
    vi.stubGlobal("URL", {
      createObjectURL: vi.fn(() => "blob:background-video"),
      revokeObjectURL,
    });
    mockVideoMetadata({ duration: 60.1, width: 1920, height: 1080 });
    const file = new File(["video"], "long.mp4", { type: "video/mp4" });

    await expect(validateBackgroundFile(file)).resolves.toBe(
      "Videos must be 60 seconds or shorter.",
    );
    expect(revokeObjectURL).toHaveBeenCalledWith("blob:background-video");
  });

  it("rejects videos larger than 50 MiB before reading metadata", async () => {
    const createObjectURL = vi.fn();
    vi.stubGlobal("URL", {
      createObjectURL,
      revokeObjectURL: vi.fn(),
    });
    const file = new File([new Uint8Array(52_428_801)], "large.mp4", {
      type: "video/mp4",
    });

    await expect(validateBackgroundFile(file)).resolves.toBe(
      "Videos must be no larger than 50 MiB.",
    );
    expect(createObjectURL).not.toHaveBeenCalled();
  });

  it("accepts a video at the 60 second limit", async () => {
    vi.stubGlobal("URL", {
      createObjectURL: vi.fn(() => "blob:background-video"),
      revokeObjectURL: vi.fn(),
    });
    mockVideoMetadata({ duration: 60, width: 1920, height: 1080 });
    const file = new File(["video"], "short.webm", { type: "video/webm" });

    await expect(validateBackgroundFile(file)).resolves.toBeNull();
  });
});

const mockVideoMetadata = (metadata: {
  duration: number;
  width: number;
  height: number;
}) => {
  const video = document.createElement("video");
  Object.defineProperties(video, {
    duration: { configurable: true, value: metadata.duration },
    videoWidth: { configurable: true, value: metadata.width },
    videoHeight: { configurable: true, value: metadata.height },
    src: {
      configurable: true,
      set: () => {
        queueMicrotask(() =>
          video.onloadedmetadata?.(new Event("loadedmetadata")),
        );
      },
    },
  });
  vi.spyOn(document, "createElement").mockReturnValue(video);
};
