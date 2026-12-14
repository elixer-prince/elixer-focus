import { useEffect, useLayoutEffect, useRef, useState } from "react";

import { getBackgroundReadUrl } from "@/features/backgrounds/services/background-api";
import { useBackgroundStore } from "@/features/backgrounds/stores/background-store";
import { useAuth } from "@/features/auth/hooks/useAuth";
import { useSyncStore } from "@/features/sync/stores/sync-store";

const MAX_TIMEOUT_MS = 2_147_483_647;

const BackgroundLayer = () => {
  const { sessionStatus } = useAuth();
  const {
    assets,
    activeBackgroundId,
    backgroundSyncInitialized,
    previewBackgroundId,
    clearAssetError,
    setAssetError,
  } = useBackgroundStore();
  const [resource, setResource] = useState<{
    id: string;
    url: string;
    expiresAt: string;
  } | null>(null);
  const [loaded, setLoaded] = useState(false);
  const [reducedMotion, setReducedMotion] = useState(
    () =>
      typeof window !== "undefined" &&
      window.matchMedia?.("(prefers-reduced-motion: reduce)").matches === true,
  );
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const targetId = previewBackgroundId ?? activeBackgroundId;
  const asset = assets.find((item) => item.id === targetId);
  const mediaType = asset?.mediaType;
  const currentResource =
    sessionStatus === "authenticated" && resource?.id === targetId
      ? resource
      : null;
  const isVisible = Boolean(
    sessionStatus === "authenticated" && asset && currentResource && loaded,
  );
  const targetIdRef = useRef(targetId);
  const sessionStatusRef = useRef(sessionStatus);
  const clockOffsetMs = useSyncStore((state) => state.clockOffsetMs);

  useEffect(() => {
    targetIdRef.current = targetId;
    sessionStatusRef.current = sessionStatus;
  }, [sessionStatus, targetId]);

  useEffect(() => {
    if (typeof window.matchMedia !== "function") return;
    const preference = window.matchMedia("(prefers-reduced-motion: reduce)");
    const updatePreference = () => setReducedMotion(preference.matches);
    updatePreference();
    preference.addEventListener("change", updatePreference);
    return () => preference.removeEventListener("change", updatePreference);
  }, []);

  useEffect(() => {
    if (
      sessionStatus !== "authenticated" ||
      !backgroundSyncInitialized ||
      !targetId ||
      (mediaType !== "image" && mediaType !== "video")
    ) {
      setResource(null);
      setLoaded(false);
      return;
    }

    let cancelled = false;
    setResource(null);
    setLoaded(false);
    clearAssetError();

    const refreshUrl = async () => {
      try {
        const signed = await getBackgroundReadUrl(targetId);
        if (cancelled) return;
        setResource({ id: targetId, ...signed });
      } catch {
        if (cancelled) return;
        setResource(null);
        setLoaded(false);
        setAssetError(
          targetId,
          "This background could not be loaded. Try it again or remove it.",
        );
      }
    };

    void refreshUrl();
    return () => {
      cancelled = true;
    };
  }, [
    backgroundSyncInitialized,
    clearAssetError,
    mediaType,
    sessionStatus,
    setAssetError,
    targetId,
  ]);

  useEffect(() => {
    if (!currentResource) return;
    const expiry = Date.parse(currentResource.expiresAt);
    if (!Number.isFinite(expiry)) return;

    const timeout = window.setTimeout(
      () => {
        const currentId = currentResource.id;
        setLoaded(false);
        setResource(null);
        void getBackgroundReadUrl(currentId)
          .then((signed) => {
            if (
              targetIdRef.current === currentId &&
              sessionStatusRef.current === "authenticated"
            ) {
              setResource({ id: currentId, ...signed });
            }
          })
          .catch(() => {
            if (
              targetIdRef.current !== currentId ||
              sessionStatusRef.current !== "authenticated"
            ) {
              return;
            }
            setAssetError(
              currentId,
              "This background could not be renewed. Try it again or remove it.",
            );
          });
      },
      Math.min(
        MAX_TIMEOUT_MS,
        Math.max(1000, expiry - Date.now() - clockOffsetMs - 60_000),
      ),
    );

    return () => window.clearTimeout(timeout);
  }, [clockOffsetMs, currentResource, setAssetError]);

  useEffect(() => {
    const video = videoRef.current;
    if (!video || mediaType !== "video" || !currentResource) return;

    const updatePlayback = () => {
      if (document.visibilityState === "hidden" || reducedMotion) {
        video.pause();
        return;
      }

      void video.play().catch(() => {
        if (targetIdRef.current !== currentResource.id) return;
        setLoaded(false);
        setResource(null);
        setAssetError(
          currentResource.id,
          "This video could not be played on this device. Choose another background or use your built in theme.",
        );
      });
    };

    document.addEventListener("visibilitychange", updatePlayback);
    updatePlayback();
    return () =>
      document.removeEventListener("visibilitychange", updatePlayback);
  }, [currentResource, mediaType, reducedMotion, setAssetError]);

  useLayoutEffect(() => {
    document.body.classList.toggle("custom-background-active", isVisible);
    return () => document.body.classList.remove("custom-background-active");
  }, [isVisible]);

  if (!asset || !currentResource) return null;

  const handleMediaError = () => {
    setLoaded(false);
    setResource(null);
    setAssetError(
      asset.id,
      asset.mediaType === "video"
        ? "This video could not be decoded on this device. Your saved choice is unchanged."
        : "This image could not be decoded on this device. Your saved choice is unchanged.",
    );
  };

  return (
    <div
      aria-hidden="true"
      className="pointer-events-none fixed inset-0 z-0 overflow-hidden"
    >
      {asset.mediaType === "image" ? (
        <img
          key={currentResource.url}
          alt=""
          className={`size-full object-cover object-center transition-opacity duration-500 motion-reduce:transition-none ${loaded ? "opacity-100" : "opacity-0"}`}
          onError={handleMediaError}
          onLoad={() => {
            clearAssetError();
            setLoaded(true);
          }}
          src={currentResource.url}
        />
      ) : (
        <video
          key={currentResource.url}
          ref={videoRef}
          autoPlay={!reducedMotion}
          className={`size-full object-cover object-center transition-opacity duration-500 motion-reduce:transition-none ${loaded ? "opacity-100" : "opacity-0"}`}
          loop
          muted
          onError={handleMediaError}
          onLoadedData={() => {
            clearAssetError();
            setLoaded(true);
          }}
          playsInline
          preload="auto"
          src={currentResource.url}
        />
      )}
    </div>
  );
};

export default BackgroundLayer;
