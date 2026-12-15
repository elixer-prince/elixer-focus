import { formatTimeInMinutesAndSeconds } from "@/utils/formatting";
import { useCallback } from "react";

let routeTitle = "Elixer Focus - Home";
let idleTitle: string | null = null;
let timerTitle: string | null = null;

const applyPageTitle = () => {
  if (typeof document === "undefined") return;
  document.title = timerTitle ?? idleTitle ?? routeTitle;
};

const usePageTitle = () => {
  const displayRemainingTimeInPageTitle = useCallback(
    (remainingSeconds: number, currentSessionType: string) => {
      const time = formatTimeInMinutesAndSeconds(remainingSeconds);

      if (currentSessionType === "Focus") {
        timerTitle = `${time} - Time to focus!`;
      } else {
        timerTitle = `${time} - Take a break!`;
      }
      applyPageTitle();
    },
    [],
  );

  const resetPageTitle = useCallback(() => {
    timerTitle = null;
    applyPageTitle();
  }, []);

  const updatePageTitle = useCallback((newTitle: string = "Elixer Focus") => {
    routeTitle = newTitle;
    applyPageTitle();
  }, []);

  const displayIdleTimeInPageTitle = useCallback((elapsedSeconds: number) => {
    idleTitle = `${formatTimeInMinutesAndSeconds(elapsedSeconds)} - Idle`;
    applyPageTitle();
  }, []);

  const clearIdlePageTitle = useCallback(() => {
    idleTitle = null;
    applyPageTitle();
  }, []);

  const clearTimerPageTitle = useCallback(() => {
    timerTitle = null;
    applyPageTitle();
  }, []);

  return {
    displayRemainingTimeInPageTitle,
    displayIdleTimeInPageTitle,
    clearIdlePageTitle,
    clearTimerPageTitle,
    resetPageTitle,
    updatePageTitle,
  };
};

export default usePageTitle;
