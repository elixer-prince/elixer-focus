import useStartCountdown from "@/features/countdown-timer/hooks/useStartCountdown";
import { Play } from "lucide-react";

const StartButton = () => {
  const { startCountdownWithSound } = useStartCountdown();

  return (
    <button className={"btn btn-primary"} onClick={startCountdownWithSound}>
      <Play size={24} />
      <span className={"max-sm:hidden"}>Start</span>
    </button>
  );
};

export default StartButton;
