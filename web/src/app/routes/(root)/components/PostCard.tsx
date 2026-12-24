import { FiBookmark, FiHeart, FiMessageCircle, FiSend } from "react-icons/fi";

export type PostCardVariant = "focus" | "media" | "reel";

export type Post = {
  id: string;
  author: string;
  status: "focusing" | "offline";
  text: string;
  type: "update" | "post";
  likes: number;
  comments: number;
  variant?: PostCardVariant;
  media?: {
    label: string;
    tone: "green" | "violet";
    src?: string;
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

const presenceColor = (status: "focusing" | "offline") =>
  status === "focusing" ? "ring-green-500" : "ring-gray-400";

const focusMediaClass = (tone: "green" | "violet") =>
  tone === "green"
    ? "via-base-200 from-green-500/20 to-teal-500/30"
    : "via-base-200 from-violet-500/20 to-fuchsia-500/30";

type MediaContentProps = {
  media: NonNullable<Post["media"]>;
  fitMode: "cover" | "contain";
};

const MediaContent = ({ media, fitMode }: MediaContentProps) => {
  if (media.src) {
    return (
      <img
        src={media.src}
        alt={media.alt ?? media.label}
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

type PostActionsProps = {
  post: Post;
  isLiked: boolean;
  onToggleLike?: (postId: string) => void;
  isBookmarked: boolean;
  onToggleBookmark?: (postId: string) => void;
  className?: string;
};

const PostActions = ({
  post,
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
      aria-label={`${isLiked ? "Unlike" : "Like"} ${post.author}'s post`}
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
      aria-label={`Comment on ${post.author}'s post`}
      className="hover:bg-base-200 focus-visible:ring-primary flex min-h-11 items-center gap-1.5 rounded-full px-3 text-sm focus-visible:ring-2 focus-visible:outline-none"
    >
      <FiMessageCircle aria-hidden="true" />
      <span>{post.comments}</span>
    </button>
    <button
      type="button"
      aria-label={`Share ${post.author}'s post`}
      className="hover:bg-base-200 focus-visible:ring-primary ml-auto flex size-11 items-center justify-center rounded-full focus-visible:ring-2 focus-visible:outline-none"
    >
      <FiSend aria-hidden="true" />
    </button>
    <button
      type="button"
      aria-label={`${isBookmarked ? "Remove bookmark from" : "Bookmark"} ${post.author}'s post`}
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

  if (isMediaVariant) {
    return (
      <article
        aria-label={`${post.author}'s post`}
        className="border-base-300 bg-base-100 overflow-hidden rounded-xl border"
      >
        <div
          className={`relative w-full overflow-hidden ${
            variant === "reel" ? "aspect-[3/4]" : "aspect-[4/5]"
          } max-h-[560px]`}
        >
          {post.media ? (
            <MediaContent media={post.media} fitMode={fitMode} />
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
              <span
                aria-hidden="true"
                className="bg-base-100/20 flex size-8 items-center justify-center rounded-full font-semibold"
              >
                {post.author[0].toUpperCase()}
              </span>
              <span className="font-medium">{post.author}</span>
              {mediaOverlay.audioLabel && (
                <span className="border-l border-white/35 pl-2 text-xs text-white/80">
                  {mediaOverlay.audioLabel}
                </span>
              )}
            </div>
          )}

          <div className="pointer-events-none absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/85 via-black/45 to-transparent px-5 pt-24 pb-5">
            <p className="text-base text-white">{post.text}</p>
          </div>
        </div>

        <PostActions
          post={post}
          isLiked={isLiked}
          onToggleLike={onToggleLike}
          isBookmarked={isBookmarked}
          onToggleBookmark={onToggleBookmark}
          className="px-3 py-2"
        />
      </article>
    );
  }

  return (
    <article
      aria-label={`${post.author}'s post`}
      className="border-base-300 bg-base-100 rounded-xl border p-5"
    >
      <div className="flex items-start gap-4">
        <div
          className={`bg-base-200 flex size-10 shrink-0 items-center justify-center rounded-full ring-2 ${presenceColor(post.status)}`}
        >
          <span className="text-sm font-semibold">
            {post.author[0].toUpperCase()}
          </span>
        </div>
        <div className="flex flex-col gap-1">
          <span className="font-medium">{post.author}</span>
          <span
            className={`text-xs font-medium ${
              post.type === "update" ? "text-green-600" : "text-base-content/50"
            }`}
          >
            {post.type === "update" ? "Focus update" : "Post"}
          </span>
        </div>
      </div>
      <p className="mt-4 text-base">{post.text}</p>

      {post.media && (
        <div className="mt-4 h-44 overflow-hidden rounded-xl">
          <MediaContent media={post.media} fitMode={fitMode} />
        </div>
      )}

      <PostActions
        post={post}
        isLiked={isLiked}
        onToggleLike={onToggleLike}
        isBookmarked={isBookmarked}
        onToggleBookmark={onToggleBookmark}
        className="mt-4 pt-3"
      />
    </article>
  );
};
