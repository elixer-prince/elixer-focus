import usePauseCountdown from "@/features/countdown-timer/hooks/usePauseCountdown";
import { Pause } from "lucide-react";

const PauseButton = () => {
  const { pauseCountdown } = usePauseCountdown();

  return (
    <button className={"btn btn-primary"} onClick={pauseCountdown}>
      <Pause size={20} />
      <span className={"max-sm:hidden"}>Pause</span>
    </button>
  );
};

export default PauseButton;
