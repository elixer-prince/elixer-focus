import useSkipCountdown from "@/features/countdown-timer/hooks/useSkipCountdown";
import { SkipForward } from "lucide-react";

const SkipButton = () => {
  const { skipCountdown } = useSkipCountdown();

  return (
    <button className={"btn btn-soft btn-warning"} onClick={skipCountdown}>
      <SkipForward size={24} />
      Skip
    </button>
  );
};

export default SkipButton;
