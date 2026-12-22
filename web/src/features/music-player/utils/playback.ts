import type { YTPlayer } from "@/features/music-player/types/player";
import type { RefObject } from "react";

export const playVideo = (playerRef: RefObject<YTPlayer | null>): void => {
  const player = playerRef.current;

  if (!player) {
    // eslint-disable-next-line no-console
    console.warn("YouTube player not available");
    return;
  }

  try {
    player.playVideo();
  } catch (error) {
    // eslint-disable-next-line no-console
    console.error("Failed to play video", error);
  }
};

export const pauseVideo = (playerRef: RefObject<YTPlayer | null>): void => {
  const player = playerRef.current;

  if (!player) {
    // eslint-disable-next-line no-console
    console.warn("YouTube player not available");
    return;
  }

  try {
    player.pauseVideo();
  } catch (error) {
    // eslint-disable-next-line no-console
    console.error("Failed to pause video", error);
  }
};
