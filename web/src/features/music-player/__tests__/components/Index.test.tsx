import MusicProvider from "@/app/providers/Music";
import { useSidebarLayout } from "@/app/layout/SidebarLayoutContext";
import SidebarLayoutProvider from "@/app/layout/SidebarLayoutProvider";
import MusicPlayer, {
  type MusicPlayerPlacement,
} from "@/features/music-player/components/Index";
import { useMusicPaused } from "@/features/music-player/stores/store";
import {
  act,
  fireEvent,
  render,
  screen,
  within,
} from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import type { Mock } from "vitest";

const SidebarToggle = () => {
  const { toggleSidebar } = useSidebarLayout();

  return (
    <button type="button" onClick={toggleSidebar}>
      Toggle sidebar
    </button>
  );
};

const MusicPlayerMock = ({
  placement = "floating",
}: {
  placement?: MusicPlayerPlacement;
}) => {
  return (
    <MusicProvider>
      <SidebarLayoutProvider>
        <SidebarToggle />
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

    expect(
      screen.getByRole("article", { name: /music player/i }),
    ).toHaveAttribute("data-placement", "sidebar");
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
      name: "Music options",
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

  it("keeps the track flexible ahead of the player controls", () => {
    render(<MusicPlayerMock />);

    const currentTrack = screen.getByRole("group", { name: "Current track" });
    expect(currentTrack.parentElement).toHaveClass(
      "grid-cols-[minmax(0,1fr)_auto_auto_auto]",
    );
  });

  it("waits for the sidebar to finish opening before showing the player", () => {
    vi.useFakeTimers();
    render(<MusicPlayerMock placement="sidebar" />);

    const player = screen.getByRole("article", { name: /music player/i });
    const toggleButton = screen.getByRole("button", { name: "Toggle sidebar" });

    fireEvent.click(toggleButton);
    fireEvent.click(toggleButton);

    expect(player).toHaveAttribute("hidden");

    act(() => vi.advanceTimersByTime(449));
    expect(player).toHaveAttribute("hidden");

    act(() => vi.advanceTimersByTime(1));
    expect(player).not.toHaveAttribute("hidden");
  });

  it("opens the song options from the overflow control", async () => {
    const user = userEvent.setup();
    render(<MusicPlayerMock />);

    const optionsButton = screen.getByRole("button", { name: "Music options" });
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
      name: "Music options",
    }).parentElement;

    expect(switcher).toHaveClass("dropdown-start");
    expect(switcher).not.toHaveClass("dropdown-end");
  });

  it("keeps floating music options aligned to the right", () => {
    render(<MusicPlayerMock />);

    const switcher = screen.getByRole("button", {
      name: "Music options",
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
