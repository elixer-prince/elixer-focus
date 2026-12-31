import {
  useSetShowVolumeSlider,
  useShowVolumeSlider,
  useVolume,
} from "@/features/music-player/stores/store";
import { Volume1, Volume2, VolumeX } from "lucide-react";

const ToggleButton = () => {
  const showVolumeSlider = useShowVolumeSlider();
  const setShowVolumeSlider = useSetShowVolumeSlider();
  const volume = useVolume();

  // Pick icon based on current volume level
  let VolumeIcon;
  if (volume === 0) {
    VolumeIcon = VolumeX;
  } else if (volume <= 50) {
    VolumeIcon = Volume1;
  } else {
    VolumeIcon = Volume2;
  }

  return (
    // Volume Toggle Button
    <button
      type="button"
      aria-label="Toggle volume controls"
      aria-controls="volume-slider-popover"
      aria-expanded={showVolumeSlider}
      className="btn btn-ghost btn-circle size-11"
      onClick={() => setShowVolumeSlider(!showVolumeSlider)}
    >
      {/* Volume Toggle Icon */}
      <VolumeIcon
        aria-hidden="true"
        className="size-6 cursor-pointer"
        focusable="false"
      />
    </button>
  );
};

export default ToggleButton;
