import useResetCountdown from "@/features/countdown-timer/hooks/useResetCountdown";
import { RotateCcw } from "lucide-react";

const ResetButton = () => {
  const { resetCountdownWithSound } = useResetCountdown();

  return (
    <button
      className={"btn btn-error btn-soft"}
      onClick={resetCountdownWithSound}
    >
      <RotateCcw size={24} />
      Reset
    </button>
  );
};

export default ResetButton;
