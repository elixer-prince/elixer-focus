import useCountdownAlerts from "@/features/countdown-timer/hooks/useCountdownAlerts";
import useCountdownContext from "@/features/countdown-timer/hooks/useCountdownContext";
import useEndTicking from "@/features/countdown-timer/hooks/useEndTicking";
import {
  dispatchTimerCommand,
  isTimerCoordinatorOwner,
} from "@/features/countdown-timer/services/timer-coordinator";
import {
  useCountdownTimerStore,
  useResetSessionProgressInSeconds,
  useSetSessionProgressInSeconds,
  useSetRemainingTimeInSeconds,
  useTimerRunId,
} from "@/features/countdown-timer/stores/countdown-store";
import {
  useCurrentSessionType,
  useTimerMode,
} from "@/features/countdown-timer/stores/session-store";
import { createStableTimerTransitionId } from "@/features/countdown-timer/utils/timer-identities";
import { calculateRemainingSeconds } from "@/features/countdown-timer/utils/calculations";
import {
  timerHasEnded,
  timerIsAboutToEnd,
} from "@/features/countdown-timer/utils/checks";
import usePageTitle from "@/hooks/usePageTitle";
import { getCurrentTimestamp } from "@/utils/date";
import { clearIntervalIfItExists } from "@/utils/interval";
import { playSound } from "@/utils/sound";
import { useCallback } from "react";

const useCountdownInterval = () => {
  const { startEndTicking, stopEndTicking } = useEndTicking();
  const { displayRemainingTimeInPageTitle } = usePageTitle();
  const { alertUserOfTimerEnd } = useCountdownAlerts();

  const {
    timerBeepSoundEffectRef,
    hasPlayedEndBeepRef,
    timerIntervalRef,
    sessionProgressIntervalRef,
  } = useCountdownContext();

  const currentSessionType = useCurrentSessionType();
  const timerMode = useTimerMode();
  const setSessionProgressInSeconds = useSetSessionProgressInSeconds();
  const resetSessionProgressInSeconds = useResetSessionProgressInSeconds();
  const timerRunId = useTimerRunId();

  const setRemainingTimeInSeconds = useSetRemainingTimeInSeconds();

  const resetSessionProgress = useCallback(() => {
    clearIntervalIfItExists(sessionProgressIntervalRef);
    resetSessionProgressInSeconds();
  }, [sessionProgressIntervalRef, resetSessionProgressInSeconds]);

  const createSessionProgressInterval = useCallback(() => {
    if (sessionProgressIntervalRef.current) return;

    const activeTimerSnapshot =
      useCountdownTimerStore.getState().activeTimerSnapshot;
    const startedAt =
      activeTimerSnapshot?.status === "running" &&
      activeTimerSnapshot.segmentStartedAt !== null
        ? Date.parse(activeTimerSnapshot.segmentStartedAt)
        : getCurrentTimestamp();
    const progressAtStart =
      activeTimerSnapshot?.status === "running"
        ? activeTimerSnapshot.sessionProgressSeconds
        : 0;

    sessionProgressIntervalRef.current = setInterval(() => {
      const now = getCurrentTimestamp();
      const progressSeconds =
        progressAtStart + Math.floor((now - startedAt) / 1_000);
      setSessionProgressInSeconds(progressSeconds);
    }, 100);
  }, [setSessionProgressInSeconds, sessionProgressIntervalRef]);

  const createNewInterval = useCallback(
    (endTime: number) => {
      return setInterval(() => {
        const now = getCurrentTimestamp();
        const remainingSeconds = calculateRemainingSeconds(now, endTime);

        displayRemainingTimeInPageTitle(remainingSeconds, currentSessionType);

        if (timerIsAboutToEnd(remainingSeconds)) startEndTicking();

        setRemainingTimeInSeconds(remainingSeconds);

        if (timerHasEnded(remainingSeconds)) {
          clearIntervalIfItExists(timerIntervalRef);
          stopEndTicking();
          if (!isTimerCoordinatorOwner()) return;

          if (!hasPlayedEndBeepRef.current) {
            hasPlayedEndBeepRef.current = true;
            playSound(timerBeepSoundEffectRef.current);
          }
          const runId = timerRunId ?? crypto.randomUUID();
          dispatchTimerCommand({
            type: "timer-ended",
            endTime,
            timerRunId: runId,
            transitionId: createStableTimerTransitionId(
              `run:${runId}:completion`,
            ),
          });
          alertUserOfTimerEnd(currentSessionType);

          const isAdaptiveFocusEnd =
            timerMode === "adaptive" && currentSessionType === "Focus";
          // In Adaptive mode a Focus session ends at its maximum and waits for
          // overrun resolution before the proportional Short Break is applied.
          if (!isAdaptiveFocusEnd) {
            resetSessionProgress();
          }
        }
      }, 100);
    },
    [
      currentSessionType,
      timerMode,
      timerRunId,
      timerBeepSoundEffectRef,
      hasPlayedEndBeepRef,
      timerIntervalRef,
      startEndTicking,
      stopEndTicking,
      resetSessionProgress,
      alertUserOfTimerEnd,
      displayRemainingTimeInPageTitle,
      setRemainingTimeInSeconds,
    ],
  );

  const runInterval = useCallback(
    (endTime: number) => {
      clearIntervalIfItExists(timerIntervalRef);
      timerIntervalRef.current = createNewInterval(endTime);
      createSessionProgressInterval();
    },
    [timerIntervalRef, createNewInterval, createSessionProgressInterval],
  );

  return { runInterval, resetSessionProgress };
};

export default useCountdownInterval;
