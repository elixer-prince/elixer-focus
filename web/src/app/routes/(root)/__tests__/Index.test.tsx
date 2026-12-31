import HomeRoute, { PostCard, StoriesBar } from "@/app/routes/(root)/Index";
import type { Post } from "@/app/routes/(root)/components/PostCard";
import { fireEvent, render, screen, within } from "@testing-library/react";
import { MemoryRouter, Route, Routes, useParams } from "react-router";

const emblaMock = vi.hoisted(() => {
  let selectedSnap = 0;
  const listeners = new Map<string, Set<() => void>>();
  const emit = (event: string) => {
    listeners.get(event)?.forEach((listener) => listener());
  };

  return {
    viewportRef: vi.fn(),
    reset: () => {
      selectedSnap = 0;
      listeners.clear();
    },
    api: {
      scrollPrev: vi.fn(() => {
        selectedSnap = (selectedSnap - 1 + 3) % 3;
        emit("select");
      }),
      scrollNext: vi.fn(() => {
        selectedSnap = (selectedSnap + 1) % 3;
        emit("select");
      }),
      scrollTo: vi.fn((index: number) => {
        selectedSnap = index;
        emit("select");
      }),
      selectedScrollSnap: vi.fn(() => selectedSnap),
      on: vi.fn((event: string, listener: () => void) => {
        const eventListeners = listeners.get(event) ?? new Set();
        eventListeners.add(listener);
        listeners.set(event, eventListeners);
      }),
      off: vi.fn((event: string, listener: () => void) => {
        listeners.get(event)?.delete(listener);
      }),
    },
  };
});

const ProfileDestination = () => {
  const { username } = useParams();
  return <h1>{username}'s profile</h1>;
};

vi.mock("embla-carousel-react", () => ({
  default: () => [emblaMock.viewportRef, emblaMock.api],
}));

vi.mock("@/hooks/usePageTitle", () => ({
  default: vi.fn(() => ({
    updatePageTitle: vi.fn(),
  })),
}));

beforeEach(() => {
  emblaMock.reset();
  vi.clearAllMocks();
});

describe("Home page", () => {
  it("renders the stories bar, optional media, and feed highlights", () => {
    render(
      <MemoryRouter>
        <HomeRoute />
      </MemoryRouter>,
    );

    expect(screen.getByRole("heading", { name: "Feed" })).toBeInTheDocument();
    expect(screen.getByRole("region", { name: "Stories" })).toBeInTheDocument();
    const focusMedia = screen.getByRole("img", {
      name: "Focus session media",
    });
    expect(focusMedia).toHaveClass("bg-base-200");
    expect(focusMedia.parentElement).toHaveClass("h-28");
    expect(document.getElementById("main-wrapper")).toHaveClass(
      "max-w-7xl",
      "xl:justify-center",
    );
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

    const alicePost = screen.getByRole("article", { name: "Alice's post" });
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
      name: "Like Alice's post",
    });
    expect(likeButton).toHaveAttribute("aria-pressed", "false");

    fireEvent.click(likeButton);

    expect(
      screen.getByRole("button", { name: "Unlike Alice's post" }),
    ).toHaveAttribute("aria-pressed", "true");
    expect(
      screen.getByRole("button", { name: "Comment on Alice's post" }),
    ).toBeInTheDocument();
  });

  it("likes a post when its content is double clicked", () => {
    render(
      <MemoryRouter>
        <HomeRoute />
      </MemoryRouter>,
    );

    const alicePost = screen.getByRole("article", { name: "Alice's post" });
    fireEvent.doubleClick(within(alicePost).getByText(/Deep work session/));

    const likeButton = screen.getByRole("button", {
      name: "Unlike Alice's post",
    });
    expect(likeButton).toHaveAttribute("aria-pressed", "true");
    expect(likeButton).toHaveTextContent("19");
  });

  it("uses clean placeholder rings when there are no stories", () => {
    render(<StoriesBar stories={[]} />);

    const stories = screen.getByRole("region", { name: "Stories" });
    expect(within(stories).getAllByLabelText("Empty story")).toHaveLength(5);
  });

  it("uses the same seeded Picsum avatar for demo profiles across the feed", () => {
    render(
      <MemoryRouter>
        <HomeRoute />
      </MemoryRouter>,
    );

    for (const name of ["Alice", "Bob", "Carol", "Dana"]) {
      expect(
        screen
          .getByRole("button", { name: `${name}'s story` })
          .querySelector("img.demo-profile-avatar"),
      ).toBeInTheDocument();
    }

    const aliceAvatarUrl = "https://picsum.photos/seed/elixer-alice/128/128";
    const aliceStory = screen.getByRole("button", { name: "Alice's story" });
    const alicePost = screen.getByRole("article", { name: "Alice's post" });

    expect(aliceStory.querySelector("img.demo-profile-avatar")).toHaveAttribute(
      "src",
      aliceAvatarUrl,
    );
    expect(alicePost.querySelector("img.demo-profile-avatar")).toHaveAttribute(
      "src",
      aliceAvatarUrl,
    );
  });

  it("opens the matching profile when a post avatar is activated", () => {
    render(
      <MemoryRouter initialEntries={["/"]}>
        <Routes>
          <Route path="/" element={<HomeRoute />} />
          <Route path="/u/:username/profile" element={<ProfileDestination />} />
        </Routes>
      </MemoryRouter>,
    );

    const avatarLink = screen.getByRole("link", {
      name: "View Alice's profile",
    });
    expect(avatarLink).toHaveAttribute("href", "/u/alice/profile");
    expect(avatarLink).toHaveClass("cursor-pointer");

    fireEvent.click(avatarLink);

    expect(
      screen.getByRole("heading", { name: "alice's profile" }),
    ).toBeVisible();
  });

  it("falls back to initials when a demo profile image fails to load", () => {
    render(<StoriesBar />);

    const aliceStory = screen.getByRole("button", { name: "Alice's story" });
    fireEvent.error(aliceStory.querySelector("img.demo-profile-avatar")!);

    expect(aliceStory.querySelector("img.demo-profile-avatar")).toBeNull();
    expect(aliceStory.querySelector(".story-avatar-content")).toHaveTextContent(
      "A",
    );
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
    expect(story.querySelector(".story-avatar-content")).toHaveClass(
      "bg-transparent",
    );
  });

  it.each([
    ["post header", "focus"],
    ["media overlay", "media"],
  ] as const)(
    "keeps an offline presence dot solid in the %s avatar",
    (_location, variant) => {
      const post: Post = {
        id: "offline-author",
        authorKey: "bob",
        text: "A quiet update",
        type: "post",
        likes: 0,
        comments: 0,
      };

      render(
        <MemoryRouter>
          <PostCard
            post={post}
            variant={variant}
            mediaOverlay={variant === "media" ? {} : undefined}
          />
        </MemoryRouter>,
      );

      const avatarLink = screen.getByRole("link", {
        name: "View Bob's profile",
      });
      const avatar = avatarLink.querySelector(".demo-profile-avatar");
      const presenceDot = within(avatarLink).getByRole("img", {
        name: "offline presence",
      });

      expect(avatarLink).not.toHaveClass("hover:opacity-80");
      expect(avatar).toHaveClass("group-hover:opacity-80");
      expect(presenceDot).toHaveClass("bg-base-content");
    },
  );

  it.each(["media", "reel"] as const)(
    "renders a %s media card with its fit mode",
    (variant) => {
      const post: Post = {
        id: "media",
        authorKey: "alice",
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
        <MemoryRouter>
          <PostCard
            post={post}
            variant={variant}
            fitMode="contain"
            mediaOverlay={{ audioLabel: "Focus audio" }}
          />
        </MemoryRouter>,
      );

      expect(
        screen.getByRole("img", { name: "Wide illustration" }),
      ).toHaveClass("object-contain");
      expect(screen.getByText("Focus audio")).toBeInTheDocument();
      expect(
        screen.getByRole("link", { name: "View Alice's profile" }),
      ).toBeInTheDocument();
      expect(
        screen.getByRole("button", { name: "Bookmark Alice's post" }),
      ).toBeInTheDocument();
    },
  );

  it("syncs carousel controls with Embla and toggles the media crop", () => {
    const post: Post = {
      id: "carousel",
      authorKey: "alice",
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

    const carousel = screen.getByRole("group", {
      name: "Alice's media carousel",
    });
    const slides = within(carousel).getAllByRole("group");
    expect(slides).toHaveLength(3);
    expect(
      within(slides[0]).getByRole("img", { name: "Carousel image" }),
    ).toHaveAttribute("src", "https://picsum.photos/seed/carousel-1/800/1000");
    expect(screen.getByText("1/3")).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: "Go to media 1" }),
    ).toHaveAttribute("aria-current", "true");

    fireEvent.click(screen.getByRole("button", { name: "Next media" }));
    expect(emblaMock.api.scrollNext).toHaveBeenCalledOnce();
    expect(screen.getByText("2/3")).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: "Go to media 2" }),
    ).toHaveAttribute("aria-current", "true");
    expect(
      within(slides[1]).getByRole("img", { name: "Carousel image" }),
    ).toHaveAttribute("src", "https://picsum.photos/seed/carousel-2/800/1000");
    fireEvent.click(screen.getByRole("button", { name: "Previous media" }));
    expect(emblaMock.api.scrollPrev).toHaveBeenCalledOnce();
    expect(screen.getByText("1/3")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Previous media" }));
    expect(screen.getByText("3/3")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Next media" }));
    expect(screen.getByText("1/3")).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "Go to media 3" }));
    expect(emblaMock.api.scrollTo).toHaveBeenCalledWith(2);
    expect(screen.getByText("3/3")).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: "Go to media 3" }),
    ).toHaveAttribute("aria-current", "true");

    fireEvent.click(screen.getByRole("button", { name: "Fit media" }));
    expect(
      screen
        .getAllByRole("img", { name: "Carousel image" })
        .every((image) => image.classList.contains("object-contain")),
    ).toBe(true);
    fireEvent.click(screen.getByRole("button", { name: "Crop media" }));
    expect(
      screen
        .getAllByRole("img", { name: "Carousel image" })
        .every((image) => image.classList.contains("object-cover")),
    ).toBe(true);
  });

  it("expands captions and shows social proof below actions", () => {
    const post: Post = {
      id: "caption",
      authorKey: "alice",
      text: "A long caption that should be clamped to two lines before it expands",
      type: "post",
      likes: 12,
      comments: 2,
      likedBy: {
        name: "Maya",
        others: 11,
      },
    };

    render(
      <MemoryRouter>
        <PostCard post={post} />
      </MemoryRouter>,
    );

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
        authorKey: "alice",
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

      render(
        <MemoryRouter>
          <PostCard post={post} variant={variant} />
        </MemoryRouter>,
      );

      const article = screen.getByRole("article", { name: "Alice's post" });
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
      authorKey: "dana",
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
