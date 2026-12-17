import { useSidebarLayout } from "@/app/layout/SidebarLayoutContext";
import MusicSwitcher from "@/features/music-player/components/MusicSwitcher/Index";
import PauseButton from "@/features/music-player/components/PauseButton";
import PlayButton from "@/features/music-player/components/PlayButton";
import VolumeControls from "@/features/music-player/components/Volume Controls/Index";
import useMusicPlayer from "@/features/music-player/hooks/useMusicPlayer";
import useMusicPlayerContext from "@/features/music-player/hooks/useMusicPlayerContext";
import {
  useChosenSongId,
  useMusicPaused,
  useSongs,
} from "@/features/music-player/stores/store";

export type MusicPlayerPlacement = "sidebar" | "floating" | "hidden";

interface MusicPlayerProps {
  placement?: MusicPlayerPlacement;
  theme?: string;
}

const MusicPlayer = ({ placement = "floating", theme }: MusicPlayerProps) => {
  const { isCollapsed, isTransitioning } = useSidebarLayout();
  const musicPaused = useMusicPaused();
  const chosenSongId = useChosenSongId();
  const songs = useSongs();
  const { playerRef } = useMusicPlayerContext();
  const chosenSong = songs.find(({ id }) => id === chosenSongId);

  useMusicPlayer();

  return (
    // Music Player
    <article
      aria-label="Music Player"
      data-placement={placement}
      data-theme={theme}
      hidden={
        placement === "hidden" ||
        (placement === "sidebar" && (isCollapsed || isTransitioning))
      }
      className="music-player border-base-content/25 hover:outline-primary/75 fixed right-(--music-player-floating-inline-inset) bottom-(--music-player-floating-bottom-inset) z-30 flex min-h-(--music-player-sidebar-min-height) items-center rounded-xl border bg-transparent p-(--music-player-compact-padding) shadow-lg outline-2 outline-transparent transition-all duration-500 select-none hover:-translate-y-0.5"
    >
      {/* Invisible Player */}
      <div ref={playerRef} className="hidden"></div>

      <div className="grid w-full min-w-0 grid-cols-[minmax(0,1fr)_auto_auto_auto] items-center gap-(--music-player-compact-control-gap)">
        <div role="group" aria-label="Current track" className="min-w-0">
          <p
            className="truncate text-sm font-semibold"
            title={chosenSong?.title ?? "Music"}
          >
            {chosenSong?.title ?? "Music"}
          </p>
          <p className="text-base-content/60 text-xs">
            {musicPaused ? "Paused" : "Playing"}
          </p>
        </div>

        <div>
          <VolumeControls />
        </div>

        <div>{musicPaused ? <PlayButton /> : <PauseButton />}</div>

        <div>
          <MusicSwitcher
            alignment={placement === "sidebar" ? "start" : "end"}
          />
        </div>
      </div>
    </article>
  );
};

export default MusicPlayer;
