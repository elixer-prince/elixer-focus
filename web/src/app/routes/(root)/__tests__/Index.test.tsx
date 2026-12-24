import HomeRoute, { PostCard, StoriesBar } from "@/app/routes/(root)/Index";
import type { Post } from "@/app/routes/(root)/components/PostCard";
import { fireEvent, render, screen, within } from "@testing-library/react";
import { MemoryRouter } from "react-router";

vi.mock("@/hooks/usePageTitle", () => ({
  default: vi.fn(() => ({
    updatePageTitle: vi.fn(),
  })),
}));

describe("Home page", () => {
  it("renders the stories bar, optional media, and feed highlights", () => {
    render(
      <MemoryRouter>
        <HomeRoute />
      </MemoryRouter>,
    );

    expect(screen.getByRole("heading", { name: "Feed" })).toBeInTheDocument();
    expect(screen.getByRole("region", { name: "Stories" })).toBeInTheDocument();
    expect(
      screen.getByRole("img", { name: "Focus session media" }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("complementary", { name: "Feed highlights" }),
    ).toBeInTheDocument();
  });

  it("uses long sample captions that visibly expand in the feed", () => {
    render(
      <MemoryRouter>
        <HomeRoute />
      </MemoryRouter>,
    );

    const articles = screen.getAllByRole("article");
    expect(articles).toHaveLength(4);
    expect(
      articles.every(
        (article) =>
          (article.querySelector("p")?.textContent?.length ?? 0) > 120,
      ),
    ).toBe(true);

    const alicePost = screen.getByRole("article", { name: "alice's post" });
    const caption = alicePost.querySelector("p");
    expect(caption).toHaveClass("line-clamp-2");

    fireEvent.click(within(alicePost).getByRole("button", { name: "more" }));

    expect(caption).not.toHaveClass("line-clamp-2");
  });

  it("toggles a post like without changing the other controls", () => {
    render(
      <MemoryRouter>
        <HomeRoute />
      </MemoryRouter>,
    );

    const likeButton = screen.getByRole("button", {
      name: "Like alice's post",
    });
    expect(likeButton).toHaveAttribute("aria-pressed", "false");

    fireEvent.click(likeButton);

    expect(
      screen.getByRole("button", { name: "Unlike alice's post" }),
    ).toHaveAttribute("aria-pressed", "true");
    expect(
      screen.getByRole("button", { name: "Comment on alice's post" }),
    ).toBeInTheDocument();
  });

  it("uses clean placeholder rings when there are no stories", () => {
    render(<StoriesBar stories={[]} />);

    const stories = screen.getByRole("region", { name: "Stories" });
    expect(within(stories).getAllByLabelText("Empty story")).toHaveLength(5);
  });

  it("shows the exact presence color on story avatars", () => {
    render(
      <StoriesBar
        stories={[
          {
            id: "idle",
            name: "Idle",
            initials: "I",
            status: "idle",
          },
        ]}
      />,
    );

    expect(screen.getByRole("img", { name: "idle presence" })).toHaveClass(
      "bg-[#f0b232]",
    );
  });

  it("keeps the presence dot on the story avatar's lower right curve", () => {
    render(
      <StoriesBar
        stories={[
          {
            id: "online",
            name: "Online",
            initials: "O",
            status: "online",
          },
        ]}
      />,
    );

    expect(screen.getByRole("img", { name: "online presence" })).toHaveClass(
      "right-1",
      "bottom-1",
    );
  });

  it("reveals the page background through the story avatar and dot gap", () => {
    render(
      <StoriesBar
        stories={[
          {
            id: "online",
            name: "Online",
            initials: "O",
            status: "online",
          },
        ]}
      />,
    );

    const story = screen.getByRole("button", { name: "Online's story" });
    const ring = story.querySelector("svg");

    expect(ring).toHaveAttribute("aria-hidden", "true");
    expect(ring?.querySelector("circle[mask]")).not.toBeNull();
    expect(ring?.querySelector("mask circle")).toHaveAttribute("r", "10");
    expect(story.querySelector(".story-avatar-initials")).toHaveClass(
      "bg-transparent",
    );
  });

  it.each(["media", "reel"] as const)(
    "renders a %s media card with its fit mode",
    (variant) => {
      const post: Post = {
        id: "media",
        author: "alice",
        status: "focusing",
        text: "A wide illustration",
        type: "post",
        likes: 3,
        comments: 1,
        media: {
          label: "Wide illustration",
          tone: "violet",
          src: "/wide-illustration.svg",
          alt: "Wide illustration",
        },
      };

      render(
        <PostCard
          post={post}
          variant={variant}
          fitMode="contain"
          mediaOverlay={{ audioLabel: "Focus audio" }}
        />,
      );

      expect(
        screen.getByRole("img", { name: "Wide illustration" }),
      ).toHaveClass("object-contain");
      expect(screen.getByText("Focus audio")).toBeInTheDocument();
      expect(
        screen.getByRole("button", { name: "Bookmark alice's post" }),
      ).toBeInTheDocument();
    },
  );

  it("moves through carousel slides and toggles the media crop", () => {
    const post: Post = {
      id: "carousel",
      author: "alice",
      status: "online",
      text: "A three image carousel",
      type: "post",
      likes: 3,
      comments: 1,
      media: {
        label: "Carousel",
        tone: "violet",
        sources: [
          "https://picsum.photos/seed/carousel-1/800/1000",
          "https://picsum.photos/seed/carousel-2/800/1000",
          "https://picsum.photos/seed/carousel-3/800/1000",
        ],
        alt: "Carousel image",
      },
    };

    render(<PostCard post={post} variant="media" />);

    expect(screen.getByText("1/3")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Next media" }));
    expect(screen.getByText("2/3")).toBeInTheDocument();
    expect(screen.getByRole("img", { name: "Carousel image" })).toHaveAttribute(
      "src",
      "https://picsum.photos/seed/carousel-2/800/1000",
    );

    fireEvent.click(screen.getByRole("button", { name: "Fit media" }));
    expect(screen.getByRole("img", { name: "Carousel image" })).toHaveClass(
      "object-contain",
    );
  });

  it("expands captions and shows social proof below actions", () => {
    const post: Post = {
      id: "caption",
      author: "alice",
      status: "idle",
      text: "A long caption that should be clamped to two lines before it expands",
      type: "post",
      likes: 12,
      comments: 2,
      likedBy: {
        name: "Maya",
        others: 11,
      },
    };

    render(<PostCard post={post} />);

    expect(
      screen.getByText(
        (_, element) => element?.textContent === "Liked by Maya and 11 others",
      ),
    ).toBeInTheDocument();
    const moreButton = screen.getByRole("button", { name: "more" });
    expect(moreButton).toHaveAttribute("aria-expanded", "false");

    fireEvent.click(moreButton);

    expect(screen.getByRole("button", { name: "less" })).toHaveAttribute(
      "aria-expanded",
      "true",
    );
  });

  it.each(["focus", "media", "reel"] as const)(
    "shows %s captions after media and social proof, and expands long text",
    (variant) => {
      const caption =
        "A long focus session gave me time to work through the details, test a few ideas, and finish a feature that had been waiting for my full attention. I am sharing a little progress from a quiet and productive afternoon.";
      const post: Post = {
        id: "caption-with-media",
        author: "alice",
        status: "focusing",
        text: caption,
        type: "post",
        likes: 12,
        comments: 2,
        likedBy: {
          name: "Maya",
          others: 11,
        },
        media: {
          label: "Caption media",
          tone: "green",
          src: "/caption-media.svg",
        },
      };

      render(<PostCard post={post} variant={variant} />);

      const article = screen.getByRole("article", { name: "alice's post" });
      const media = within(article).getByRole("img", { name: "Caption media" });
      const likedBy = within(article).getByText(
        (_, element) => element?.textContent === "Liked by Maya and 11 others",
      );
      const captionText = within(article).getByText(caption);

      expect(
        media.compareDocumentPosition(likedBy) &
          Node.DOCUMENT_POSITION_FOLLOWING,
      ).toBeTruthy();
      expect(
        likedBy.compareDocumentPosition(captionText) &
          Node.DOCUMENT_POSITION_FOLLOWING,
      ).toBeTruthy();
      expect(captionText).toHaveClass("line-clamp-2");

      fireEvent.click(within(article).getByRole("button", { name: "more" }));

      expect(captionText).not.toHaveClass("line-clamp-2");
    },
  );

  it("defaults reel audio to muted and toggles it", () => {
    const post: Post = {
      id: "reel",
      author: "dana",
      status: "offline",
      text: "A reel",
      type: "post",
      likes: 4,
      comments: 1,
      media: {
        label: "Reel",
        tone: "green",
        src: "/reel.svg",
        alt: "Reel",
      },
    };

    render(<PostCard post={post} variant="reel" />);

    const muteButton = screen.getByRole("button", { name: "Unmute reel" });
    expect(muteButton).toHaveAttribute("aria-pressed", "false");

    fireEvent.click(muteButton);

    expect(screen.getByRole("button", { name: "Mute reel" })).toHaveAttribute(
      "aria-pressed",
      "true",
    );
  });
});
