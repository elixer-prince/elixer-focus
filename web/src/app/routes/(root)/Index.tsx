import usePageTitle from "@/hooks/usePageTitle";
import { useState } from "react";
import { FiHeart, FiMessageCircle, FiSend } from "react-icons/fi";

const presenceColor = (status: "focusing" | "offline") =>
  status === "focusing" ? "ring-green-500" : "ring-gray-400";

type Story = {
  id: string;
  name: string;
  initials: string;
};

type StoryPlaceholder = {
  id: string;
  name?: undefined;
  initials?: undefined;
};

type Post = {
  id: string;
  author: string;
  status: "focusing" | "offline";
  text: string;
  type: "update" | "post";
  likes: number;
  comments: number;
  media?: {
    label: string;
    tone: "green" | "violet";
  };
};

const fakeStories: Story[] = [
  { id: "you", name: "Your story", initials: "Y" },
  { id: "alice", name: "Alice", initials: "A" },
  { id: "bob", name: "Bob", initials: "B" },
  { id: "carol", name: "Carol", initials: "C" },
  { id: "dana", name: "Dana", initials: "D" },
];

const fakePosts: Post[] = [
  {
    id: "1",
    author: "alice",
    status: "focusing",
    text: "Deep work session on the new feature",
    type: "update",
    likes: 18,
    comments: 4,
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
  },
  {
    id: "3",
    author: "carol",
    status: "focusing",
    text: "Studying for finals",
    type: "update",
    likes: 11,
    comments: 2,
    media: {
      label: "Study session media",
      tone: "violet",
    },
  },
];

const placeholderStories: StoryPlaceholder[] = Array.from(
  { length: 5 },
  (_, index) => ({
    id: `placeholder-${index}`,
  }),
);

const isStory = (story: Story | StoryPlaceholder): story is Story =>
  story.name !== undefined;

export const StoriesBar = ({
  stories = fakeStories,
}: {
  stories?: Story[];
}) => {
  const visibleStories = stories.length > 0 ? stories : placeholderStories;

  return (
    <section aria-label="Stories" className="overflow-x-auto pb-2">
      <div className="flex min-w-max items-start gap-4">
        {visibleStories.map((story) =>
          isStory(story) ? (
            <button
              key={story.id}
              type="button"
              aria-label={`${story.name}'s story`}
              className="flex w-16 flex-col items-center gap-1.5"
            >
              <span className="from-primary to-secondary flex size-14 items-center justify-center rounded-full bg-gradient-to-br p-[3px]">
                <span className="bg-base-100 flex size-full items-center justify-center rounded-full text-sm font-semibold">
                  {story.initials}
                </span>
              </span>
              <span className="w-full truncate text-center text-xs">
                {story.name}
              </span>
            </button>
          ) : (
            <div
              key={story.id}
              aria-label="Empty story"
              role="img"
              className="flex w-16 flex-col items-center gap-1.5"
            >
              <span className="border-base-content/30 bg-base-200 size-14 rounded-full border border-dashed" />
              <span className="bg-base-200 h-3 w-12 rounded-full" />
            </div>
          ),
        )}
      </div>
    </section>
  );
};

const HomeRoute = () => {
  const { updatePageTitle } = usePageTitle();
  const [likedPosts, setLikedPosts] = useState<Set<string>>(new Set());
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

  return (
    <div
      id="main-wrapper"
      className="mx-auto grid max-w-6xl grid-cols-1 gap-8 px-4 py-6 lg:grid-cols-[minmax(0,38rem)_18rem]"
    >
      <div className="min-w-0 lg:-translate-x-3">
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

            return (
              <article
                key={post.id}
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
                      className={`text-xs font-medium ${post.type === "update" ? "text-green-600" : "text-base-content/50"}`}
                    >
                      {post.type === "update" ? "Focus update" : "Post"}
                    </span>
                  </div>
                </div>
                <p className="mt-4 text-base">{post.text}</p>

                {post.media && (
                  <div
                    role="img"
                    aria-label={post.media.label}
                    className={`mt-4 flex min-h-44 items-end rounded-xl bg-gradient-to-br p-4 ${post.media.tone === "green" ? "via-base-200 from-green-500/20 to-teal-500/30" : "via-base-200 from-violet-500/20 to-fuchsia-500/30"}`}
                  >
                    <span className="bg-base-100/80 rounded-full px-3 py-1 text-xs font-medium backdrop-blur-sm">
                      {post.media.label}
                    </span>
                  </div>
                )}

                <div className="border-base-300 mt-4 flex items-center gap-2 border-t pt-3">
                  <button
                    type="button"
                    aria-label={`${isLiked ? "Unlike" : "Like"} ${post.author}'s post`}
                    aria-pressed={isLiked}
                    className={`flex min-h-9 items-center gap-1.5 rounded-full px-3 text-sm transition-colors ${isLiked ? "bg-primary text-primary-content" : "hover:bg-base-200"}`}
                    onClick={() => toggleLike(post.id)}
                  >
                    <FiHeart
                      aria-hidden="true"
                      className={isLiked ? "fill-current" : ""}
                    />
                    <span>{post.likes + (isLiked ? 1 : 0)}</span>
                  </button>
                  <button
                    type="button"
                    aria-label={`Comment on ${post.author}'s post`}
                    className="hover:bg-base-200 flex min-h-9 items-center gap-1.5 rounded-full px-3 text-sm"
                  >
                    <FiMessageCircle aria-hidden="true" />
                    <span>{post.comments}</span>
                  </button>
                  <button
                    type="button"
                    aria-label={`Share ${post.author}'s post`}
                    className="hover:bg-base-200 ml-auto flex size-9 items-center justify-center rounded-full"
                  >
                    <FiSend aria-hidden="true" />
                  </button>
                </div>
              </article>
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
