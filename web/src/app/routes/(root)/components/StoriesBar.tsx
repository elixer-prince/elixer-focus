import { useId } from "react";
import DemoProfileAvatar from "@/app/components/DemoProfileAvatar";

export type Story = {
  id: string;
  name: string;
  initials: string;
  status?: "focusing" | "online" | "idle" | "offline" | "invisible";
};

type StoryPlaceholder = {
  id: string;
  name?: undefined;
  initials?: undefined;
};

const fakeStories: Story[] = [
  { id: "you", name: "Your story", initials: "Y", status: "online" },
  { id: "alice", name: "Alice", initials: "A", status: "focusing" },
  { id: "bob", name: "Bob", initials: "B", status: "idle" },
  { id: "carol", name: "Carol", initials: "C", status: "invisible" },
  { id: "dana", name: "Dana", initials: "D", status: "offline" },
];

const placeholderStories: StoryPlaceholder[] = Array.from(
  { length: 5 },
  (_, index) => ({
    id: `placeholder-${index}`,
  }),
);

const storyAvatarCutout =
  "radial-gradient(circle 10px at calc(100% - 6px) calc(100% - 6px), transparent 10px, black 10px)";

const isStory = (story: Story | StoryPlaceholder): story is Story =>
  story.name !== undefined;

const presenceDotClass = (status: NonNullable<Story["status"]>) => {
  if (status === "focusing" || status === "online") {
    return "bg-[#23a55a]";
  }

  if (status === "idle") {
    return "bg-[#f0b232]";
  }

  return "bg-[#80848e]";
};

const PresenceDot = ({ status }: { status: NonNullable<Story["status"]> }) => {
  const label = status === "focusing" ? "focused" : status;

  return (
    <span
      role="img"
      aria-label={`${label} presence`}
      className={`absolute right-1 bottom-1 size-4 rounded-full ${presenceDotClass(status)}`}
    />
  );
};

const StoryAvatar = ({ story }: { story: Story }) => {
  const id = useId().replace(/:/g, "");
  const gradientId = `story-ring-gradient-${id}`;
  const maskId = `story-ring-mask-${id}`;

  return (
    <span className="relative flex size-18 items-center justify-center rounded-full">
      <svg
        aria-hidden="true"
        className="absolute inset-0 size-full"
        viewBox="0 0 72 72"
      >
        <defs>
          <linearGradient id={gradientId} x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stopColor="var(--color-primary)" />
            <stop offset="100%" stopColor="var(--color-secondary)" />
          </linearGradient>
          <mask id={maskId}>
            <rect width="72" height="72" fill="white" />
            <circle cx="60" cy="60" r="10" fill="black" />
          </mask>
        </defs>
        <circle
          cx="36"
          cy="36"
          r="34.5"
          fill="none"
          stroke={`url(#${gradientId})`}
          strokeWidth="3"
          mask={`url(#${maskId})`}
          className="transition-[r] duration-300 ease-out group-hover/story:[r:31.5px] group-focus-visible/story:[r:31.5px] motion-reduce:transition-none"
        />
      </svg>
      <span
        className="story-avatar-content relative flex size-15 items-center justify-center rounded-full bg-transparent"
        style={{
          maskImage: storyAvatarCutout,
          WebkitMaskImage: storyAvatarCutout,
        }}
      >
        <DemoProfileAvatar
          username={story.id}
          fallbackText={story.initials}
          className="flex size-full items-center justify-center rounded-full bg-transparent text-sm font-semibold"
        />
      </span>
      <PresenceDot status={story.status ?? "offline"} />
    </span>
  );
};

export const StoriesBar = ({
  stories = fakeStories,
}: {
  stories?: Story[];
}) => {
  const visibleStories = stories.length > 0 ? stories : placeholderStories;

  return (
    <div className="relative">
      <section
        aria-label="Stories"
        className="[scrollbar-width:none] overflow-x-auto pb-2 [&::-webkit-scrollbar]:hidden"
      >
        <div className="flex min-w-max items-start gap-4">
          {visibleStories.map((story) =>
            isStory(story) ? (
              <button
                key={story.id}
                type="button"
                aria-label={`${story.name}'s story`}
                className="group/story focus-visible:ring-primary focus-visible:ring-offset-base-100 flex w-18 cursor-pointer flex-col items-center gap-1.5 rounded-full focus-visible:ring-2 focus-visible:ring-offset-2 focus-visible:outline-none"
              >
                <StoryAvatar story={story} />
                <span className="w-full truncate text-center text-xs">
                  {story.name}
                </span>
              </button>
            ) : (
              <div
                key={story.id}
                aria-label="Empty story"
                role="img"
                className="flex w-18 flex-col items-center gap-1.5"
              >
                <span className="border-base-content/30 bg-base-200 size-18 rounded-full border border-dashed" />
                <span className="bg-base-200 h-3 w-12 rounded-full" />
              </div>
            ),
          )}
        </div>
      </section>
    </div>
  );
};
