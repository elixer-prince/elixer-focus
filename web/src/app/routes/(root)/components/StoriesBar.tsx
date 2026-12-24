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
      className={`border-base-100 absolute -right-1 -bottom-1 size-4 rounded-full border-2 ${presenceDotClass(status)}`}
    />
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
                className="focus-visible:ring-primary focus-visible:ring-offset-base-100 flex w-18 flex-col items-center gap-1.5 rounded-full focus-visible:ring-2 focus-visible:ring-offset-2 focus-visible:outline-none"
              >
                <span className="from-primary to-secondary relative flex size-18 items-center justify-center rounded-full bg-gradient-to-br p-[3px]">
                  <span className="bg-base-100 flex size-full items-center justify-center rounded-full p-[3px]">
                    <span className="bg-base-200 flex size-full items-center justify-center rounded-full text-sm font-semibold">
                      {story.initials}
                    </span>
                  </span>
                  <PresenceDot status={story.status ?? "offline"} />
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
