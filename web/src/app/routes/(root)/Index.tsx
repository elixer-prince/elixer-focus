import usePageTitle from "@/hooks/usePageTitle";
import { useState } from "react";
import { PostCard, type Post } from "@/app/routes/(root)/components/PostCard";
import { StoriesBar } from "@/app/routes/(root)/components/StoriesBar";

export { PostCard, StoriesBar };

const fakePosts: Post[] = [
  {
    id: "1",
    author: "alice",
    status: "focusing",
    text: "Deep work session on the new feature",
    type: "update",
    likes: 18,
    comments: 4,
    likedBy: {
      name: "Maya",
      others: 17,
    },
    media: {
      label: "Focus session media",
      tone: "green",
    },
  },
  {
    id: "2",
    author: "bob",
    status: "offline",
    text: "Just shipped v2.0",
    type: "post",
    likes: 32,
    comments: 7,
    likedBy: {
      name: "Jordan",
      others: 31,
    },
  },
  {
    id: "3",
    author: "carol",
    status: "focusing",
    text: "Studying for finals",
    type: "update",
    variant: "media",
    likes: 11,
    comments: 2,
    likedBy: {
      name: "Sam",
      others: 10,
    },
    media: {
      label: "Study session media",
      tone: "violet",
      sources: [
        "https://picsum.photos/seed/study-1/800/1000",
        "https://picsum.photos/seed/study-2/800/1000",
        "https://picsum.photos/seed/study-3/800/1000",
      ],
      alt: "Study session carousel",
    },
  },
  {
    id: "4",
    author: "dana",
    status: "offline",
    text: "A quiet reel from today's focus session",
    type: "post",
    variant: "reel",
    likes: 24,
    comments: 5,
    likedBy: {
      name: "Alex",
      others: 23,
    },
    media: {
      label: "Focus reel",
      tone: "green",
      src: "https://picsum.photos/seed/focus-reel/800/1000",
      alt: "Focus reel",
    },
  },
];

const HomeRoute = () => {
  const { updatePageTitle } = usePageTitle();
  const [likedPosts, setLikedPosts] = useState<Set<string>>(new Set());
  const [bookmarkedPosts, setBookmarkedPosts] = useState<Set<string>>(
    new Set(),
  );
  updatePageTitle("Elixer Focus - Feed");

  const toggleLike = (postId: string) => {
    setLikedPosts((current) => {
      const next = new Set(current);
      if (next.has(postId)) {
        next.delete(postId);
      } else {
        next.add(postId);
      }
      return next;
    });
  };

  const toggleBookmark = (postId: string) => {
    setBookmarkedPosts((current) => {
      const next = new Set(current);
      if (next.has(postId)) {
        next.delete(postId);
      } else {
        next.add(postId);
      }
      return next;
    });
  };

  return (
    <div
      id="main-wrapper"
      className="mx-auto grid max-w-6xl grid-cols-1 gap-6 px-4 py-6 lg:grid-cols-[minmax(0,38rem)_18rem]"
    >
      <div className="min-w-0">
        <header className="border-base-300 mb-5 border-b pb-4">
          <div className="mb-4">
            <h1 className="text-xl font-bold">Feed</h1>
            <p className="text-base-content/60 text-sm">
              Posts from people you follow
            </p>
          </div>
          <StoriesBar />
        </header>

        <div className="flex flex-col gap-4">
          {fakePosts.map((post) => {
            const isLiked = likedPosts.has(post.id);
            const isBookmarked = bookmarkedPosts.has(post.id);

            return (
              <PostCard
                key={post.id}
                post={post}
                variant={post.variant ?? "focus"}
                mediaOverlay={
                  post.variant === "media" || post.variant === "reel"
                    ? { audioLabel: post.media?.label }
                    : undefined
                }
                isLiked={isLiked}
                onToggleLike={toggleLike}
                isBookmarked={isBookmarked}
                onToggleBookmark={toggleBookmark}
              />
            );
          })}
        </div>
      </div>

      <aside
        aria-label="Feed highlights"
        className="hidden flex-col gap-4 lg:flex"
      >
        <section className="border-base-300 bg-base-100 rounded-xl border p-4">
          <h2 className="text-sm font-semibold">Live now</h2>
          <p className="text-base-content/60 mt-2 text-sm">
            Three focus sessions are active.
          </p>
        </section>
        <section className="border-base-300 bg-base-100 rounded-xl border p-4">
          <h2 className="text-sm font-semibold">Focus pulse</h2>
          <p className="text-base-content/60 mt-2 text-sm">
            Your friends have logged 42 focus minutes today.
          </p>
        </section>
      </aside>
    </div>
  );
};

export default HomeRoute;
