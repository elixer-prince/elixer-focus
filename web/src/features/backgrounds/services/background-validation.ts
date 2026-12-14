const IMAGE_TYPES = new Set(["image/jpeg", "image/png", "image/webp"]);
const VIDEO_TYPES = new Set(["video/mp4", "video/webm"]);

export const validateBackgroundFile = async (
  file: File,
): Promise<string | null> => {
  if (IMAGE_TYPES.has(file.type)) {
    if (file.size < 1 || file.size > 10_485_760) {
      return "Images must be no larger than 10 MiB.";
    }

    try {
      const image = await createImageBitmap(file);
      const exceedsPixelLimit = image.width * image.height > 40_000_000;
      image.close();
      return exceedsPixelLimit
        ? "Images must be no larger than 40 megapixels."
        : null;
    } catch {
      return "This image could not be decoded. Choose a valid JPEG, PNG, or WebP file.";
    }
  }

  if (VIDEO_TYPES.has(file.type)) {
    if (file.size < 1 || file.size > 52_428_800) {
      return "Videos must be no larger than 50 MiB.";
    }

    const url = URL.createObjectURL(file);
    try {
      const metadata = await readVideoMetadata(url);
      if (!Number.isFinite(metadata.duration) || metadata.duration <= 0) {
        return "The video duration could not be read.";
      }
      if (metadata.duration > 60) {
        return "Videos must be 60 seconds or shorter.";
      }
      if (metadata.width < 1 || metadata.height < 1) {
        return "The video dimensions could not be read.";
      }
      return null;
    } catch {
      return "This video could not be read. Choose a valid MP4 or WebM file.";
    } finally {
      URL.revokeObjectURL(url);
    }
  }

  return "Choose a JPEG, PNG, WebP, MP4, or WebM file.";
};

type VideoMetadata = { duration: number; width: number; height: number };

export const readVideoMetadata = (url: string): Promise<VideoMetadata> =>
  new Promise((resolve, reject) => {
    const video = document.createElement("video");
    video.preload = "metadata";
    video.onloadedmetadata = () =>
      resolve({
        duration: video.duration,
        width: video.videoWidth,
        height: video.videoHeight,
      });
    video.onerror = () =>
      reject(new Error("Video metadata could not be read."));
    video.src = url;
  });
