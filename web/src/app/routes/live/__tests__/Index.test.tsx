import { render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router";
import LiveRoute from "@/app/routes/live/Index";

vi.mock("@/hooks/usePageTitle", () => ({
  default: vi.fn(() => ({
    updatePageTitle: vi.fn(),
  })),
}));

describe("Live page", () => {
  it("shows the demo broadcaster's seeded profile avatar", () => {
    const { container } = render(
      <MemoryRouter>
        <LiveRoute />
      </MemoryRouter>,
    );

    expect(container.querySelector("img.demo-profile-avatar")).toHaveAttribute(
      "src",
      "https://picsum.photos/seed/elixer-alice/128/128",
    );
    expect(screen.getAllByRole("link", { name: "Join" })).toHaveLength(2);
  });
});
