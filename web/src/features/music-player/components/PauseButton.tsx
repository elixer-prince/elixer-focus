import { useSetMusicPaused } from "@/features/music-player/stores/store";
import { MdPause } from "react-icons/md";

const PauseButton = () => {
  const setMusicPaused = useSetMusicPaused();

  return (
    // Pause Button
    <button
      aria-label="Pause music button"
      className="border-base-content/50 hover:bg-base-content/10 flex size-8 cursor-pointer items-center justify-center rounded-full border transition-colors"
      onClick={() => {
        setMusicPaused(true);
      }}
    >
      {/* Pause Icon */}
      <MdPause role="img" aria-label="Pause music button" size={24} />
    </button>
  );
};

export default PauseButton;
