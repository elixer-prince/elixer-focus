import ToggleButton from "@/features/music-player/components/Volume Controls/ToggleButton";
import useMusicPlayerContext from "@/features/music-player/hooks/useMusicPlayerContext";
import {
  useSetVolume,
  useShowVolumeSlider,
  useSetShowVolumeSlider,
  useVolume,
} from "@/features/music-player/stores/store";
import type { ChangeEvent, FocusEvent } from "react";

const VolumeControls = () => {
  const volume = useVolume();
  const showVolumeSlider = useShowVolumeSlider();
  const setShowVolumeSlider = useSetShowVolumeSlider();
  const setVolume = useSetVolume();
  const { playerInstanceRef } = useMusicPlayerContext();

  const handleVolumeChange = (event: ChangeEvent<HTMLInputElement>) => {
    const newVolume = Number(event.target.value);
    setVolume(newVolume);
    playerInstanceRef.current?.setVolume(newVolume);
  };

  const handleBlur = (event: FocusEvent<HTMLElement>) => {
    if (!event.currentTarget.contains(event.relatedTarget as Node | null)) {
      setShowVolumeSlider(false);
    }
  };

  return (
    // Volume Controls
    <section
      aria-label="Volume controls"
      className="dropdown dropdown-top dropdown-center pointer-events-auto"
      onBlur={handleBlur}
      onKeyDown={(event) => {
        if (event.key === "Escape") {
          setShowVolumeSlider(false);
        }
      }}
    >
      <ToggleButton />

      {showVolumeSlider && (
        // Volume Slider
        <div
          id="volume-slider-popover"
          aria-label="Volume slider popover"
          className="dropdown-content border-base-content/20 bg-base-100 rounded-box h-(--music-player-volume-popover-height) w-fit border p-3 shadow-lg"
        >
          <input
            aria-label="Volume slider"
            className="range range-xs range-primary range-vertical h-full w-auto rounded-full"
            type="range"
            min="0"
            max="100"
            value={volume}
            onChange={handleVolumeChange}
          />
        </div>
      )}
    </section>
  );
};

export default VolumeControls;
