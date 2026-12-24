export type Story = {
  id: string;
  name: string;
  initials: string;
};

type StoryPlaceholder = {
  id: string;
  name?: undefined;
  initials?: undefined;
};

const fakeStories: Story[] = [
  { id: "you", name: "Your story", initials: "Y" },
  { id: "alice", name: "Alice", initials: "A" },
  { id: "bob", name: "Bob", initials: "B" },
  { id: "carol", name: "Carol", initials: "C" },
  { id: "dana", name: "Dana", initials: "D" },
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
                <span className="from-primary to-secondary flex size-18 items-center justify-center rounded-full bg-gradient-to-br p-[3px]">
                  <span className="bg-base-100 flex size-full items-center justify-center rounded-full p-[2px]">
                    <span className="bg-base-200 flex size-full items-center justify-center rounded-full text-sm font-semibold">
                      {story.initials}
                    </span>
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
                className="flex w-18 flex-col items-center gap-1.5"
              >
                <span className="border-base-content/30 bg-base-200 size-18 rounded-full border border-dashed" />
                <span className="bg-base-200 h-3 w-12 rounded-full" />
              </div>
            ),
          )}
        </div>
      </section>
      <div
        aria-hidden="true"
        className="from-base-100 pointer-events-none absolute inset-y-0 left-0 w-4 bg-gradient-to-r to-transparent"
      />
      <div
        aria-hidden="true"
        className="from-base-100 pointer-events-none absolute inset-y-0 right-0 w-4 bg-gradient-to-l to-transparent"
      />
    </div>
  );
};
