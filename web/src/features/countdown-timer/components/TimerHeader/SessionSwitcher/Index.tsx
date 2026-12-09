import DropdownButton from "@/features/countdown-timer/components/TimerHeader/SessionSwitcher/DropdownToggle";
import OptionsContainer from "@/features/countdown-timer/components/TimerHeader/SessionSwitcher/OptionsContainer";
import { useTimerMode } from "@/features/countdown-timer/stores/session-store";

const SessionSwitcher = () => {
  const timerMode = useTimerMode();

  if (timerMode === "adaptive" || timerMode === "stopwatch") return null;

  return (
    <div className="session-switcher dropdown dropdown-center">
      <DropdownButton />
      <OptionsContainer />
    </div>
  );
};

export default SessionSwitcher;
