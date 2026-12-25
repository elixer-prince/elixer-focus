import useEmblaCarousel from "embla-carousel-react";
import { useEffect, useState, type MouseEvent as ReactMouseEvent } from "react";
import DemoProfileAvatar from "@/app/components/DemoProfileAvatar";
import {
  getDemoProfileByKey,
  type DemoProfileUsername,
  type PresenceStatus,
} from "@/app/data/demo-profiles";
import {
  FiBookmark,
  FiChevronLeft,
  FiChevronRight,
  FiHeart,
  FiMessageCircle,
  FiSend,
  FiVolume2,
  FiVolumeX,
} from "react-icons/fi";
import { Link } from "react-router";

export type PostCardVariant = "focus" | "media" | "reel";

export type Post = {
  id: string;
  authorKey: DemoProfileUsername;
  text: string;
  type: "update" | "post";
  likes: number;
  comments: number;
  likedBy?: {
    name: string;
    others: number;
  };
  variant?: PostCardVariant;
  media?: {
    label: string;
    tone: "green" | "violet";
    src?: string;
    sources?: string[];
    alt?: string;
  };
};

type PostCardProps = {
  post: Post;
  variant?: PostCardVariant;
  fitMode?: "cover" | "contain";
  mediaOverlay?: {
    audioLabel?: string;
  };
  isLiked?: boolean;
  onToggleLike?: (postId: string) => void;
  isBookmarked?: boolean;
  onToggleBookmark?: (postId: string) => void;
};

const presenceDotClass = (status: PresenceStatus) => {
  if (status === "focusing" || status === "online") {
    return "bg-success";
  }

  if (status === "idle") {
    return "bg-warning";
  }

  return "bg-base-content";
};

const PresenceDot = ({ status }: { status: PresenceStatus }) => {
  const label = status === "focusing" ? "focused" : status;

  return (
    <span
      role="img"
      aria-label={`${label} presence`}
      className={`border-base-100 absolute -right-0.5 -bottom-0.5 size-3.5 rounded-full border-2 ${presenceDotClass(status)}`}
    />
  );
};

const focusMediaClass = (tone: "green" | "violet") =>
  tone === "green"
    ? "via-base-200 from-green-500/20 to-teal-500/30"
    : "via-base-200 from-violet-500/20 to-fuchsia-500/30";

type MediaContentProps = {
  media: NonNullable<Post["media"]>;
  fitMode: "cover" | "contain";
  src?: string;
};

const MediaContent = ({ media, fitMode, src }: MediaContentProps) => {
  const [hasError, setHasError] = useState(false);

  if (src && !hasError) {
    return (
      <img
        src={src}
        alt={media.alt ?? media.label}
        onError={() => setHasError(true)}
        className={`h-full w-full ${
          fitMode === "contain" ? "object-contain" : "object-cover"
        }`}
      />
    );
  }

  return (
    <div
      role="img"
      aria-label={media.label}
      className={`flex h-full w-full items-end bg-gradient-to-br p-4 ${focusMediaClass(media.tone)}`}
    >
      <span className="bg-base-100/80 rounded-full px-3 py-1 text-xs font-medium backdrop-blur-sm">
        {media.label}
      </span>
    </div>
  );
};

const Caption = ({
  text,
  className = "",
  buttonClassName = "",
}: {
  text: string;
  className?: string;
  buttonClassName?: string;
}) => {
  const [isExpanded, setIsExpanded] = useState(false);

  return (
    <div>
      <p className={`${isExpanded ? "" : "line-clamp-2"} ${className}`}>
        {text}
      </p>
      <button
        type="button"
        aria-expanded={isExpanded}
        onClick={() => setIsExpanded((current) => !current)}
        className={`mt-1 text-xs font-semibold underline-offset-2 hover:underline focus-visible:ring-2 focus-visible:outline-none ${buttonClassName}`}
      >
        {isExpanded ? "less" : "more"}
      </button>
    </div>
  );
};

type PostActionsProps = {
  post: Post;
  authorName: string;
  isLiked: boolean;
  onToggleLike?: (postId: string) => void;
  isBookmarked: boolean;
  onToggleBookmark?: (postId: string) => void;
  className?: string;
};

const PostActions = ({
  post,
  authorName,
  isLiked,
  onToggleLike,
  isBookmarked,
  onToggleBookmark,
  className = "",
}: PostActionsProps) => (
  <div
    className={`border-base-300 flex items-center gap-1 border-t ${className}`}
  >
    <button
      type="button"
      aria-label={`${isLiked ? "Unlike" : "Like"} ${authorName}'s post`}
      aria-pressed={isLiked}
      disabled={!onToggleLike}
      className={`focus-visible:ring-primary flex min-h-11 items-center gap-1.5 rounded-full px-3 text-sm transition-colors focus-visible:ring-2 focus-visible:outline-none disabled:cursor-not-allowed disabled:opacity-50 ${
        isLiked ? "bg-primary text-primary-content" : "hover:bg-base-200"
      }`}
      onClick={() => onToggleLike?.(post.id)}
    >
      <FiHeart aria-hidden="true" className={isLiked ? "fill-current" : ""} />
      <span>{post.likes + (isLiked ? 1 : 0)}</span>
    </button>
    <button
      type="button"
      aria-label={`Comment on ${authorName}'s post`}
      className="hover:bg-base-200 focus-visible:ring-primary flex min-h-11 items-center gap-1.5 rounded-full px-3 text-sm focus-visible:ring-2 focus-visible:outline-none"
    >
      <FiMessageCircle aria-hidden="true" />
      <span>{post.comments}</span>
    </button>
    <button
      type="button"
      aria-label={`Share ${authorName}'s post`}
      className="hover:bg-base-200 focus-visible:ring-primary ml-auto flex size-11 items-center justify-center rounded-full focus-visible:ring-2 focus-visible:outline-none"
    >
      <FiSend aria-hidden="true" />
    </button>
    <button
      type="button"
      aria-label={`${isBookmarked ? "Remove bookmark from" : "Bookmark"} ${authorName}'s post`}
      aria-pressed={isBookmarked}
      disabled={!onToggleBookmark}
      className={`hover:bg-base-200 focus-visible:ring-primary flex size-11 items-center justify-center rounded-full focus-visible:ring-2 focus-visible:outline-none disabled:cursor-not-allowed disabled:opacity-50 ${
        isBookmarked ? "text-primary" : ""
      }`}
      onClick={() => onToggleBookmark?.(post.id)}
    >
      <FiBookmark
        aria-hidden="true"
        className={isBookmarked ? "fill-current" : ""}
      />
    </button>
  </div>
);

const PostSocialProof = ({
  post,
  authorName,
}: {
  post: Post;
  authorName: string;
}) => {
  const likedBy = post.likedBy ?? {
    name: authorName,
    others: Math.max(post.likes - 1, 0),
  };

  return (
    <div className="border-base-300 flex items-center gap-2 border-t px-3 py-2 text-sm">
      <span
        aria-hidden="true"
        className="bg-base-200 flex size-5 shrink-0 items-center justify-center rounded-full text-[10px] font-semibold"
      >
        {likedBy.name[0].toUpperCase()}
      </span>
      <span>
        Liked by <strong>{likedBy.name}</strong> and{" "}
        <strong>{likedBy.others} others</strong>
      </span>
    </div>
  );
};

const getMediaSources = (post: Post) => {
  if (post.media?.sources?.length) {
    return post.media.sources;
  }

  if (post.media?.src) {
    return [post.media.src];
  }

  return Array.from(
    { length: 3 },
    (_, index) => `https://picsum.photos/seed/${post.id}-${index + 1}/800/1000`,
  );
};

export const PostCard = ({
  post,
  variant = "focus",
  fitMode = "cover",
  mediaOverlay,
  isLiked = false,
  onToggleLike,
  isBookmarked = false,
  onToggleBookmark,
}: PostCardProps) => {
  const isMediaVariant = variant === "media" || variant === "reel";
  const [currentSlide, setCurrentSlide] = useState(0);
  const [currentFitMode, setCurrentFitMode] = useState(fitMode);
  const [isMuted, setIsMuted] = useState(true);
  const [emblaRef, emblaApi] = useEmblaCarousel({ loop: true });
  const media = post.media;
  const mediaSources = getMediaSources(post);
  useEffect(() => {
    if (!emblaApi) {
      return;
    }

    const syncSelectedSlide = () => {
      setCurrentSlide(emblaApi.selectedScrollSnap());
    };

    syncSelectedSlide();
    emblaApi.on("select", syncSelectedSlide);
    emblaApi.on("reInit", syncSelectedSlide);

    return () => {
      emblaApi.off("select", syncSelectedSlide);
      emblaApi.off("reInit", syncSelectedSlide);
    };
  }, [emblaApi]);
  const safeSlide = mediaSources.length
    ? Math.min(currentSlide, mediaSources.length - 1)
    : 0;
  const currentSource = mediaSources[safeSlide];
  const author = getDemoProfileByKey(post.authorKey);
  const handlePostDoubleClick = (event: ReactMouseEvent<HTMLElement>) => {
    if (
      event.target instanceof Element &&
      event.target.closest("button, a, input, textarea, select")
    ) {
      return;
    }

    if (!isLiked) {
      onToggleLike?.(post.id);
    }
  };

  if (isMediaVariant) {
    return (
      <article
        aria-label={`${author.displayName}'s post`}
        className="border-base-300 bg-base-100 overflow-hidden rounded-xl border"
        onDoubleClick={handlePostDoubleClick}
      >
        <div
          className={`relative w-full overflow-hidden ${
            variant === "reel" ? "aspect-[3/4]" : "aspect-[4/5]"
          } max-h-[560px]`}
        >
          {media ? (
            variant === "media" ? (
              <div
                ref={emblaRef}
                role="group"
                aria-label={`${author.displayName}'s media carousel`}
                aria-roledescription="carousel"
                className="h-full w-full overflow-hidden"
              >
                <div
                  className="flex h-full"
                  style={{ touchAction: "pan-y pinch-zoom" }}
                >
                  {mediaSources.map((source, index) => (
                    <div
                      key={`${source}-${index}`}
                      role="group"
                      aria-label={`${index + 1} of ${mediaSources.length}`}
                      aria-roledescription="slide"
                      className="h-full min-w-0 flex-[0_0_100%]"
                    >
                      <MediaContent
                        media={media}
                        fitMode={currentFitMode}
                        src={source}
                      />
                    </div>
                  ))}
                </div>
              </div>
            ) : (
              <MediaContent
                key={currentSource}
                media={media}
                fitMode={currentFitMode}
                src={currentSource}
              />
            )
          ) : (
            <div
              role="img"
              aria-label="Media unavailable"
              className="bg-base-200 flex h-full w-full items-center justify-center text-sm"
            >
              Media unavailable
            </div>
          )}

          {mediaOverlay && (
            <div className="absolute top-4 left-4 flex items-center gap-2 rounded-full bg-black/55 px-3 py-2 text-sm text-white backdrop-blur-sm">
              <Link
                aria-label={`View ${author.displayName}'s profile`}
                className="focus-visible:ring-primary group flex size-11 shrink-0 cursor-pointer items-center justify-center rounded-full focus-visible:ring-2 focus-visible:outline-none"
                to={`/u/${author.username}/profile`}
              >
                <span className="relative flex size-8 items-center justify-center rounded-full">
                  <DemoProfileAvatar
                    username={author.username}
                    className="bg-base-100/20 flex size-8 items-center justify-center rounded-full font-semibold group-hover:opacity-80"
                  />
                  <PresenceDot status={author.presence} />
                </span>
              </Link>
              <span className="font-medium">{author.displayName}</span>
              {mediaOverlay.audioLabel && (
                <span className="border-l border-white/35 pl-2 text-xs text-white/80">
                  {mediaOverlay.audioLabel}
                </span>
              )}
            </div>
          )}

          {variant === "media" && mediaSources.length > 1 && (
            <>
              <button
                type="button"
                aria-label="Previous media"
                onClick={() => emblaApi?.scrollPrev()}
                className="absolute top-1/2 left-3 flex size-11 -translate-y-1/2 items-center justify-center rounded-full bg-black/55 text-white backdrop-blur-sm focus-visible:ring-2 focus-visible:ring-white focus-visible:outline-none"
              >
                <FiChevronLeft aria-hidden="true" />
              </button>
              <button
                type="button"
                aria-label="Next media"
                onClick={() => emblaApi?.scrollNext()}
                className="absolute top-1/2 right-3 flex size-11 -translate-y-1/2 items-center justify-center rounded-full bg-black/55 text-white backdrop-blur-sm focus-visible:ring-2 focus-visible:ring-white focus-visible:outline-none"
              >
                <FiChevronRight aria-hidden="true" />
              </button>
            </>
          )}

          {variant === "media" && (
            <div className="absolute top-4 right-4 flex items-center gap-2">
              {mediaSources.length > 1 && (
                <span
                  aria-live="polite"
                  className="rounded-full bg-black/55 px-3 py-1 text-xs text-white backdrop-blur-sm"
                >
                  {safeSlide + 1}/{mediaSources.length}
                </span>
              )}
              <button
                type="button"
                aria-label={
                  currentFitMode === "cover" ? "Fit media" : "Crop media"
                }
                onClick={() =>
                  setCurrentFitMode((current) =>
                    current === "cover" ? "contain" : "cover",
                  )
                }
                className="min-h-11 rounded-full bg-black/55 px-3 py-1 text-xs text-white backdrop-blur-sm focus-visible:ring-2 focus-visible:ring-white focus-visible:outline-none"
              >
                {currentFitMode === "cover" ? "Fit" : "Crop"}
              </button>
            </div>
          )}

          {variant === "media" && mediaSources.length > 1 && (
            <div className="absolute inset-x-0 bottom-4 flex justify-center gap-2">
              {mediaSources.map((source, index) => (
                <button
                  key={source}
                  type="button"
                  aria-label={`Go to media ${index + 1}`}
                  aria-current={safeSlide === index ? "true" : undefined}
                  onClick={() => emblaApi?.scrollTo(index)}
                  className="flex size-11 items-center justify-center rounded-full focus-visible:ring-2 focus-visible:ring-white focus-visible:outline-none"
                >
                  <span
                    aria-hidden="true"
                    className={`size-2 rounded-full border border-white/70 ${
                      safeSlide === index ? "bg-white" : "bg-black/35"
                    }`}
                  />
                </button>
              ))}
            </div>
          )}

          {variant === "reel" && (
            <button
              type="button"
              aria-label={isMuted ? "Unmute reel" : "Mute reel"}
              aria-pressed={!isMuted}
              onClick={() => setIsMuted((current) => !current)}
              className="absolute right-4 bottom-4 z-20 flex size-11 items-center justify-center rounded-full bg-black/55 text-white backdrop-blur-sm focus-visible:ring-2 focus-visible:ring-white focus-visible:outline-none"
            >
              {isMuted ? (
                <FiVolumeX aria-hidden="true" />
              ) : (
                <FiVolume2 aria-hidden="true" />
              )}
            </button>
          )}
        </div>

        <PostActions
          post={post}
          authorName={author.displayName}
          isLiked={isLiked}
          onToggleLike={onToggleLike}
          isBookmarked={isBookmarked}
          onToggleBookmark={onToggleBookmark}
          className="px-3 py-2"
        />
        <PostSocialProof post={post} authorName={author.displayName} />
        <div className="px-5 pb-4">
          <Caption text={post.text} className="text-sm" />
        </div>
      </article>
    );
  }

  return (
    <article
      aria-label={`${author.displayName}'s post`}
      className="border-base-300 bg-base-100 rounded-xl border p-5"
      onDoubleClick={handlePostDoubleClick}
    >
      <div className="flex items-start gap-4">
        <Link
          aria-label={`View ${author.displayName}'s profile`}
          className="focus-visible:ring-primary group relative flex size-11 shrink-0 cursor-pointer items-center justify-center rounded-full focus-visible:ring-2 focus-visible:outline-none"
          to={`/u/${author.username}/profile`}
        >
          <DemoProfileAvatar
            username={author.username}
            className="bg-base-200 flex size-10 shrink-0 items-center justify-center rounded-full text-sm font-semibold group-hover:opacity-80"
          />
          <PresenceDot status={author.presence} />
        </Link>
        <div className="flex flex-col gap-1">
          <span className="font-medium">{author.displayName}</span>
          <span
            className={`text-xs font-medium ${
              post.type === "update" ? "text-green-600" : "text-base-content/50"
            }`}
          >
            {post.type === "update" ? "Focus update" : "Post"}
          </span>
        </div>
      </div>
      {post.media && (
        <div className="mt-4 h-44 overflow-hidden rounded-xl">
          <MediaContent
            media={post.media}
            fitMode={fitMode}
            src={post.media.src}
          />
        </div>
      )}

      <PostActions
        post={post}
        authorName={author.displayName}
        isLiked={isLiked}
        onToggleLike={onToggleLike}
        isBookmarked={isBookmarked}
        onToggleBookmark={onToggleBookmark}
        className="mt-4 pt-3"
      />
      <PostSocialProof post={post} authorName={author.displayName} />
      <div className="mt-4">
        <Caption text={post.text} />
      </div>
    </article>
  );
};
