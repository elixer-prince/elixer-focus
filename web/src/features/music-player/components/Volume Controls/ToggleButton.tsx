import {
  useSetShowVolumeSlider,
  useShowVolumeSlider,
  useVolume,
} from "@/features/music-player/stores/store";
import { MdVolumeOff, MdVolumeDown, MdVolumeUp } from "react-icons/md";

const ToggleButton = () => {
  const showVolumeSlider = useShowVolumeSlider();
  const setShowVolumeSlider = useSetShowVolumeSlider();
  const volume = useVolume();

  // Pick icon based on current volume level
  let VolumeIcon;
  if (volume === 0) {
    VolumeIcon = MdVolumeOff;
  } else if (volume <= 50) {
    VolumeIcon = MdVolumeDown;
  } else {
    VolumeIcon = MdVolumeUp;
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
