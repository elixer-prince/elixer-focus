import ButtonControls from "@/features/countdown-timer/components/ButtonControls/Index";
import CountdownEndTime from "@/features/countdown-timer/components/CountdownEndTime";
import CountdownDisplay from "@/features/countdown-timer/components/TimerDisplay/Index";
import CountdownHeader from "@/features/countdown-timer/components/TimerHeader/Index";
import NotificationStatus from "@/features/countdown-timer/components/NotificationStatus";
import { useTimerMode } from "@/features/countdown-timer/stores/session-store";

const CountdownTimerContainer = () => {
  const timerMode = useTimerMode();
  const isStopwatch = timerMode === "stopwatch";

  return (
    <section className="timer-container flex w-150 max-w-full flex-col items-center justify-center gap-4 rounded-xl p-8">
      <CountdownHeader />
      <CountdownDisplay />
      {!isStopwatch && <CountdownEndTime />}
      <ButtonControls />
      {!isStopwatch && <NotificationStatus />}
    </section>
  );
};

export default CountdownTimerContainer;
