import useCountdownContext from "@/features/countdown-timer/hooks/useCountdownContext";
import useEndTicking from "@/features/countdown-timer/hooks/useEndTicking";
import { dispatchTimerCommand } from "@/features/countdown-timer/services/timer-coordinator";
import {
  useCountdownTimerStore,
  useSetRemainingTimeInSeconds,
  useSetTimerPaused,
  useSetTimerRunning,
} from "@/features/countdown-timer/stores/countdown-store";
import { createStableTimerTransitionId } from "@/features/countdown-timer/utils/timer-identities";
import { convertMillisecondsToSeconds } from "@/utils/conversion";
import { getCurrentTimestamp } from "@/utils/date";
import { clearIntervalIfItExists } from "@/utils/interval";
import { saveToLocalStorage } from "@/utils/storage";
import { useCallback } from "react";

const useCountdownTimerHelpers = () => {
  const { stopEndTicking } = useEndTicking();

  const setTimerRunning = useSetTimerRunning();
  const setTimerPaused = useSetTimerPaused();
  const setRemainingTimeInSeconds = useSetRemainingTimeInSeconds();

  const { timerEndTimeRef, timerIntervalRef, isEndTickingRef } =
    useCountdownContext();

  const timerShouldNotBeActiveOnRefresh = useCallback((): boolean => {
    return timerEndTimeRef.current === null;
  }, [timerEndTimeRef]);

  const timerShouldBeTickingOnRefresh = useCallback(
    (remainingSeconds: number): boolean => {
      return (
        remainingSeconds > 0 &&
        remainingSeconds <= 10 &&
        !isEndTickingRef.current
      );
    },
    [isEndTickingRef],
  );

  const timerEndedWhileAway = useCallback(
    (remainingSeconds: number): boolean => {
      return remainingSeconds <= 0;
    },
    [],
  );

  const handleEndedTimerWhileAway = useCallback(() => {
    stopEndTicking();
    const runId = useCountdownTimerStore.getState().timerRunId;
    const endTime = timerEndTimeRef.current;
    setRemainingTimeInSeconds(0);
    setTimerPaused(true);
    setTimerRunning(false);
    clearIntervalIfItExists(timerIntervalRef);
    saveToLocalStorage("timerEndTime", null);
    if (runId === null) {
      dispatchTimerCommand({ type: "skip" });
      return;
    }
    dispatchTimerCommand({
      type: "timer-ended",
      endTime: endTime ?? Date.now(),
      timerRunId: runId,
      transitionId: createStableTimerTransitionId(`run:${runId}:completion`),
    });
  }, [
    timerIntervalRef,
    timerEndTimeRef,
    stopEndTicking,
    setRemainingTimeInSeconds,
    setTimerPaused,
    setTimerRunning,
  ]);

  const calculateNewRemainingSeconds = useCallback(
    (endTime: number): number => {
      if (!timerEndTimeRef.current) return 0;

      const now = getCurrentTimestamp();

      return Math.max(
        0,
        Math.round(convertMillisecondsToSeconds(endTime - now)),
      );
    },
    [timerEndTimeRef],
  );

  return {
    timerShouldNotBeActiveOnRefresh,
    timerShouldBeTickingOnRefresh,
    timerEndedWhileAway,
    handleEndedTimerWhileAway,
    calculateNewRemainingSeconds,
  };
};

export default useCountdownTimerHelpers;
