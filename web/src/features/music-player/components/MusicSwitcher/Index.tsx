import DropdownToggle from "@/features/music-player/components/MusicSwitcher/DropdownToggle";
import OptionsContainer from "@/features/music-player/components/MusicSwitcher/OptionsContainer";

interface MusicSwitcherProps {
  alignment?: "start" | "end";
}

const MusicSwitcher = ({ alignment = "end" }: MusicSwitcherProps) => {
  return (
    <div
      className={`music-switcher dropdown dropdown-top ${alignment === "start" ? "dropdown-start" : "dropdown-end"}`}
    >
      <DropdownToggle />
      <OptionsContainer />
    </div>
  );
};

export default MusicSwitcher;
