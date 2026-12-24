import MusicProvider from "@/app/providers/Music";
import { useSidebarLayout } from "@/app/layout/SidebarLayoutContext";
import SidebarLayoutProvider from "@/app/layout/SidebarLayoutProvider";
import Sidebar from "@/features/ui/navigation/Sidebar/Default/components/Index";
import MusicPlayer, {
  type MusicPlayerPlacement,
} from "@/features/music-player/components/Index";
import { useMusicPaused } from "@/features/music-player/stores/store";
import { fireEvent, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router";
import type { Mock } from "vitest";

const SidebarHoverTarget = () => {
  const { setPointerOver } = useSidebarLayout();

  return (
    <div
      data-testid="sidebar-hover-target"
      onMouseEnter={() => setPointerOver(true)}
      onMouseLeave={() => setPointerOver(false)}
    />
  );
};

const MusicPlayerMock = ({
  placement = "floating",
  withSidebarHoverTarget = false,
}: {
  placement?: MusicPlayerPlacement;
  withSidebarHoverTarget?: boolean;
}) => {
  return (
    <MusicProvider>
      <SidebarLayoutProvider>
        {withSidebarHoverTarget && <SidebarHoverTarget />}
        <MusicPlayer placement={placement} />
      </SidebarLayoutProvider>
    </MusicProvider>
  );
};

// Mocks

vi.mock(
  import("@/features/music-player/stores/store"),
  async (importOriginal) => {
    const original = await importOriginal();
    return {
      ...original,
      useMusicPaused: vi.fn(),
    };
  },
);

beforeEach(() => {
  vi.clearAllMocks();
});

afterEach(() => {
  vi.useRealTimers();
});

// Tests

describe("Music Player", () => {
  it("should render the music player component", () => {
    render(<MusicPlayerMock />);

    expect(
      screen.getByRole("article", { name: /music player/i }),
    ).toBeInTheDocument();
  });

  it("should keep the selected placement on the player", () => {
    render(<MusicPlayerMock placement="sidebar" />);

    const player = screen.getByRole("article", { name: /music player/i });
    expect(player).toHaveAttribute("data-placement", "sidebar");
    expect(player).not.toHaveClass("pointer-events-none");
  });

  it("lets floating player controls receive pointer events through the shell", () => {
    (useMusicPaused as Mock).mockReturnValue(true);
    render(<MusicPlayerMock />);

    const player = screen.getByRole("article", { name: /music player/i });
    expect(player).toHaveClass("pointer-events-none");
    expect(
      screen.getByRole("button", { name: "Play music button" }),
    ).toHaveClass("pointer-events-auto");
    expect(
      screen
        .getByRole("button", { name: "Toggle volume controls" })
        .closest("section"),
    ).toHaveClass("pointer-events-auto");
    expect(
      screen
        .getByRole("button", { name: "Music settings" })
        .closest(".music-switcher"),
    ).toHaveClass("pointer-events-auto");
  });

  it("should not render the play button when not paused", () => {
    (useMusicPaused as Mock).mockReturnValue(false);

    render(<MusicPlayerMock />);

    const playButton = screen.queryByRole("button", {
      name: /play music button/i,
    });
    expect(playButton).not.toBeInTheDocument();
  });

  it("should render the play button when paused", () => {
    (useMusicPaused as Mock).mockReturnValue(true);

    render(<MusicPlayerMock />);

    const playButton = screen.getByRole("button", {
      name: /play music button/i,
    });
    expect(playButton).toBeInTheDocument();
  });

  it("should not render the pause button when paused", () => {
    (useMusicPaused as Mock).mockReturnValue(true);

    render(<MusicPlayerMock />);

    const pauseButton = screen.queryByRole("button", {
      name: /pause music button/i,
    });
    expect(pauseButton).not.toBeInTheDocument();
  });

  it("should render the pause button when playing", () => {
    (useMusicPaused as Mock).mockReturnValue(false);

    render(<MusicPlayerMock />);

    const pauseButton = screen.getByRole("button", {
      name: /pause music button/i,
    });
    expect(pauseButton).toBeInTheDocument();
  });

  it("should render the music switcher component", () => {
    render(<MusicPlayerMock />);

    const musicSwitcher = screen.getByRole("button", {
      name: "Music settings",
    });
    expect(musicSwitcher).toBeInTheDocument();
  });

  it("shows the published playback status", () => {
    (useMusicPaused as Mock).mockReturnValue(true);

    render(<MusicPlayerMock />);

    const currentTrack = screen.getByRole("group", { name: "Current track" });
    expect(
      within(currentTrack).getByText("Calming White Noise"),
    ).toBeInTheDocument();
    expect(within(currentTrack).getByText("Paused")).toBeInTheDocument();
    expect(
      screen.queryByRole("progressbar", { name: "Song progress" }),
    ).not.toBeInTheDocument();
  });

  it("shows the full song title on hover", () => {
    render(<MusicPlayerMock />);

    const currentTrack = screen.getByRole("group", { name: "Current track" });
    expect(
      within(currentTrack).getByText("Calming White Noise"),
    ).toHaveAttribute("title", "Calming White Noise");
  });

  it("places play between the settings and volume controls", () => {
    (useMusicPaused as Mock).mockReturnValue(true);
    render(<MusicPlayerMock />);

    const currentTrack = screen.getByRole("group", { name: "Current track" });
    const controls = currentTrack.parentElement;
    expect(controls).toHaveClass("grid-cols-[minmax(0,1fr)_auto_auto_auto]");
    expect(controls?.children[0]).toContainElement(currentTrack);
    expect(controls?.children[1]).toContainElement(
      screen.getByRole("button", { name: "Music settings" }),
    );
    expect(controls?.children[2]).toContainElement(
      screen.getByRole("button", { name: "Play music button" }),
    );
    expect(controls?.children[3]).toContainElement(
      screen.getByRole("button", { name: "Toggle volume controls" }),
    );
  });

  it("shows only a centered music note control while the sidebar is collapsed", () => {
    (useMusicPaused as Mock).mockReturnValue(true);
    render(<MusicPlayerMock placement="sidebar" withSidebarHoverTarget />);

    const player = screen.getByRole("article", { name: /music player/i });
    const compactButton = screen.getByRole("button", {
      name: "Toggle music playback",
    });

    expect(player).toHaveAttribute("data-player-expanded", "false");
    expect(player).not.toHaveAttribute("hidden");
    expect(compactButton).toBeInTheDocument();
    expect(compactButton).toHaveClass("size-11");
    expect(compactButton).toHaveClass("focus-visible:outline-2");
    expect(compactButton.querySelector("svg")).toHaveAttribute(
      "data-testid",
      "music-player-note-icon",
    );
    expect(
      player.querySelector(".music-player-expanded-controls"),
    ).toBeInTheDocument();

    fireEvent.mouseEnter(screen.getByTestId("sidebar-hover-target"));

    expect(player).toHaveAttribute("data-player-expanded", "true");
    expect(
      screen.getByRole("button", { name: "Play music button" }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: "Music settings" }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: "Toggle volume controls" }),
    ).toBeInTheDocument();
    expect(
      player.querySelector(".music-player-compact-control"),
    ).toBeInTheDocument();
  });

  it("does not expand the sidebar player from its own hover or focus", async () => {
    const user = userEvent.setup();
    render(<MusicPlayerMock placement="sidebar" />);

    const player = screen.getByRole("article", { name: /music player/i });

    fireEvent.mouseEnter(player);
    expect(player).toHaveAttribute("data-player-expanded", "false");
    expect(document.querySelector(".app-shell")).toHaveAttribute(
      "data-sidebar-expanded",
      "false",
    );

    await user.tab();
    expect(player).toHaveAttribute("data-player-expanded", "false");
    expect(document.querySelector(".app-shell")).toHaveAttribute(
      "data-sidebar-expanded",
      "false",
    );
  });

  it("expands automatically with the sidebar", () => {
    render(<MusicPlayerMock placement="sidebar" withSidebarHoverTarget />);

    const player = screen.getByRole("article", { name: /music player/i });
    fireEvent.mouseEnter(screen.getByTestId("sidebar-hover-target"));

    expect(player).toHaveAttribute("data-player-expanded", "true");
    expect(document.querySelector(".app-shell")).toHaveAttribute(
      "data-sidebar-expanded",
      "true",
    );
  });

  it("stays expanded while moving from the sidebar to the player", () => {
    render(
      <MemoryRouter>
        <MusicProvider>
          <SidebarLayoutProvider>
            <Sidebar />
            <MusicPlayer placement="sidebar" />
          </SidebarLayoutProvider>
        </MusicProvider>
      </MemoryRouter>,
    );

    const sidebar = screen.getByRole("navigation", {
      name: "Main navigation",
    });
    const player = screen.getByRole("article", { name: /music player/i });

    fireEvent.mouseEnter(sidebar);
    fireEvent.mouseLeave(sidebar, { relatedTarget: player });

    expect(sidebar).toHaveAttribute("data-expanded", "true");
    expect(player).toHaveAttribute("data-player-expanded", "true");

    fireEvent.mouseLeave(player, { relatedTarget: document.body });

    expect(sidebar).toHaveAttribute("data-expanded", "false");
    expect(player).toHaveAttribute("data-player-expanded", "false");
  });

  it("opens song management from the settings control", async () => {
    const user = userEvent.setup();
    render(<MusicPlayerMock />);

    const optionsButton = screen.getByRole("button", {
      name: "Music settings",
    });
    expect(
      screen.queryByRole("button", { name: /switch song/i }),
    ).not.toBeInTheDocument();

    await user.click(optionsButton);

    expect(
      screen.getByRole("radio", { name: "Switch to 'Calming White Noise'" }),
    ).toBeInTheDocument();
  });

  it("opens sidebar music options toward the center of the screen", () => {
    render(<MusicPlayerMock placement="sidebar" withSidebarHoverTarget />);
    fireEvent.mouseEnter(screen.getByTestId("sidebar-hover-target"));

    const switcher = screen.getByRole("button", {
      name: "Music settings",
    }).parentElement;

    expect(switcher).toHaveClass("dropdown-start");
    expect(switcher).not.toHaveClass("dropdown-end");
  });

  it("keeps floating music options aligned to the right", () => {
    render(<MusicPlayerMock />);

    const switcher = screen.getByRole("button", {
      name: "Music settings",
    }).parentElement;

    expect(switcher).toHaveClass("dropdown-end");
    expect(switcher).not.toHaveClass("dropdown-start");
  });

  it("opens the volume slider in a popover", async () => {
    const user = userEvent.setup();
    render(<MusicPlayerMock />);

    await user.click(
      screen.getByRole("button", { name: "Toggle volume controls" }),
    );

    const slider = screen.getByRole("slider", { name: "Volume slider" });
    expect(slider.parentElement).toHaveClass("dropdown-content");
  });
});
