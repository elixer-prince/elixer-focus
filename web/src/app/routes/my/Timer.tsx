import CountdownTimerContainer from "@/features/countdown-timer/components/Index";
import usePageTitle from "@/hooks/usePageTitle";

const TimerRoute = () => {
  const { updatePageTitle } = usePageTitle();
  updatePageTitle("Elixer Focus - Timer");

  return (
    <div className="mx-auto flex max-w-2xl flex-col items-center gap-4 p-4">
      <h1 className="text-2xl font-bold">Timer</h1>
      <CountdownTimerContainer />
    </div>
  );
};

export default TimerRoute;
