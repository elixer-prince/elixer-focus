import CountdownTimerContainer from "@/features/countdown-timer/components/Index";
import { useTimerRunning } from "@/features/countdown-timer/stores/countdown-store";
import { Button } from "@/components/ui";
import useOpenTaskDrawer from "@/features/tasks/context/useOpenTaskDrawer";
import usePageTitle from "@/hooks/usePageTitle";

const HomeRoute = () => {
  const { updatePageTitle } = usePageTitle();
  const timerRunning = useTimerRunning();
  const openTaskDrawer = useOpenTaskDrawer();

  if (!timerRunning) updatePageTitle("Elixer Focus - Home");

  return (
    <div
      id="main-wrapper"
      className="flex flex-col items-center justify-center gap-8 p-8"
    >
      <CountdownTimerContainer />
      <Button
        type="button"
        color="outline"
        className="min-h-11"
        onClick={openTaskDrawer}
        aria-label="Open tasks"
      >
        Tasks
      </Button>
    </div>
  );
};

export default HomeRoute;
