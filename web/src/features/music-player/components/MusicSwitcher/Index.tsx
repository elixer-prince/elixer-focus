import DropdownToggle from "@/features/music-player/components/MusicSwitcher/DropdownToggle";
import OptionsContainer from "@/features/music-player/components/MusicSwitcher/OptionsContainer";

const MusicSwitcher = ({ alignment }: { alignment: "start" | "end" }) => {
  return (
    <div
      className={`music-switcher dropdown dropdown-top pointer-events-auto ${alignment === "start" ? "dropdown-start" : "dropdown-end"}`}
    >
      <DropdownToggle />
      <OptionsContainer />
    </div>
  );
};

export default MusicSwitcher;
