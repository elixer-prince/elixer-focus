import MusicProvider from "@/app/providers/Music";
import SidebarLayoutProvider from "@/app/layout/SidebarLayoutProvider";
import MusicPlayer, {
  type MusicPlayerPlacement,
} from "@/features/music-player/components/Index";
import { useMusicPaused } from "@/features/music-player/stores/store";
import { fireEvent, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import type { Mock } from "vitest";

const MusicPlayerMock = ({
  placement = "floating",
}: {
  placement?: MusicPlayerPlacement;
}) => {
  return (
    <MusicProvider>
      <SidebarLayoutProvider>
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

  it("keeps the play control anchored before the flexible track", () => {
    render(<MusicPlayerMock />);

    const currentTrack = screen.getByRole("group", { name: "Current track" });
    expect(currentTrack.parentElement).toHaveClass(
      "grid-cols-[auto_minmax(0,1fr)_auto_auto]",
    );
    expect(currentTrack.parentElement?.firstElementChild).toContainElement(
      screen.getByRole("button", { name: "Play music button" }),
    );
  });

  it("keeps a compact play control visible in the collapsed sidebar rail", () => {
    (useMusicPaused as Mock).mockReturnValue(true);
    render(<MusicPlayerMock placement="sidebar" />);

    const player = screen.getByRole("article", { name: /music player/i });
    const playButton = screen.getByRole("button", {
      name: /play music button/i,
    });

    expect(player).toHaveAttribute("data-player-expanded", "false");
    expect(player).not.toHaveAttribute("hidden");
    expect(playButton).toBeInTheDocument();
    expect(playButton).toHaveClass("size-11");
    expect(playButton).toHaveClass("focus-visible:outline-2");
  });

  it("expands the sidebar player on hover or keyboard focus", async () => {
    const user = userEvent.setup();
    render(<MusicPlayerMock placement="sidebar" />);

    const player = screen.getByRole("article", { name: /music player/i });

    fireEvent.mouseEnter(player);
    expect(player).toHaveAttribute("data-player-expanded", "true");
    expect(document.querySelector(".app-shell")).toHaveAttribute(
      "data-sidebar-expanded",
      "true",
    );
    fireEvent.mouseLeave(player);
    expect(player).toHaveAttribute("data-player-expanded", "false");
    expect(document.querySelector(".app-shell")).toHaveAttribute(
      "data-sidebar-expanded",
      "false",
    );

    await user.tab();
    expect(player).toHaveAttribute("data-player-expanded", "true");
    expect(document.querySelector(".app-shell")).toHaveAttribute(
      "data-sidebar-expanded",
      "true",
    );

    await user.tab({ shift: true });
    expect(player).toHaveAttribute("data-player-expanded", "false");
    expect(document.querySelector(".app-shell")).toHaveAttribute(
      "data-sidebar-expanded",
      "false",
    );
  });

  it("does not stay expanded after a pointer focused control is left", async () => {
    const user = userEvent.setup();
    render(<MusicPlayerMock placement="sidebar" />);

    const player = screen.getByRole("article", { name: /music player/i });
    await user.click(screen.getByRole("button", { name: "Music settings" }));
    fireEvent.mouseLeave(player);

    expect(player).toHaveAttribute("data-player-expanded", "false");
    expect(document.querySelector(".app-shell")).toHaveAttribute(
      "data-sidebar-expanded",
      "false",
    );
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
    render(<MusicPlayerMock placement="sidebar" />);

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
