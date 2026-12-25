import { render, screen } from "@testing-library/react";
import { StoriesBar } from "@/app/routes/(root)/components/StoriesBar";

describe("StoriesBar", () => {
  it("moves the ring inward without scaling the avatar", () => {
    render(
      <StoriesBar stories={[{ id: "alice", name: "Alice", initials: "A" }]} />,
    );

    const story = screen.getByRole("button", { name: "Alice's story" });
    const ring = story.querySelector("circle[mask]");
    const avatar = story.querySelector(".story-avatar-content");

    expect(story).toHaveClass("cursor-pointer", "group/story");
    expect(ring).toHaveAttribute("r", "34.5");
    expect(ring).toHaveAttribute("stroke-width", "3");
    expect(avatar).toHaveAttribute(
      "style",
      expect.stringContaining(
        "mask-image: radial-gradient(circle 10px at calc(100% - 6px) calc(100% - 6px), transparent 9px, black 10px)",
      ),
    );
    expect(ring).toHaveClass(
      "transition-[r]",
      "duration-300",
      "ease-out",
      "group-hover/story:[r:31.5px]",
      "group-focus-visible/story:[r:31.5px]",
      "motion-reduce:transition-none",
    );
    expect(avatar).toHaveClass("size-15");
    expect(avatar).not.toHaveClass(
      "group-hover/story:scale-110",
      "group-focus-visible/story:scale-110",
    );
  });
});
