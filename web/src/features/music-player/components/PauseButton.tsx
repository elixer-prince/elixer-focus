import { useSetMusicPaused } from "@/features/music-player/stores/store";
import { MdMusicNote, MdPause } from "react-icons/md";

const PauseButton = ({ compact = false }: { compact?: boolean }) => {
  const setMusicPaused = useSetMusicPaused();

  return (
    // Pause Button
    <button
      aria-label={compact ? "Toggle music playback" : "Pause music button"}
      className="border-base-content/50 hover:bg-base-content/10 pointer-events-auto flex size-11 cursor-pointer items-center justify-center rounded-full border transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-(--color-primary)"
      onClick={() => {
        setMusicPaused(true);
      }}
    >
      {/* Pause Icon */}
      {compact ? (
        <MdMusicNote
          aria-hidden="true"
          className="size-6"
          data-testid="music-player-note-icon"
          focusable="false"
        />
      ) : (
        <MdPause aria-hidden="true" className="size-6" focusable="false" />
      )}
    </button>
  );
};

export default PauseButton;
