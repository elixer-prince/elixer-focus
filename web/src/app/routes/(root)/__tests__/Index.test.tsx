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
});
