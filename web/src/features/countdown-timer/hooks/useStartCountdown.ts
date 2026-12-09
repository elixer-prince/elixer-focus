import useCountdownContext from "@/features/countdown-timer/hooks/useCountdownContext";
import useCountdownHelpers from "@/features/countdown-timer/hooks/useCountdownHelpers";
import useCountdownInterval from "@/features/countdown-timer/hooks/useCountdownInterval";
import useEndTicking from "@/features/countdown-timer/hooks/useEndTicking";
import useNotification from "@/features/countdown-timer/hooks/useNotification";
import { dispatchTimerCommand } from "@/features/countdown-timer/services/timer-coordinator";
import {
  useActiveTimerSnapshot,
  useSetRemainingTimeInSeconds,
  useSetTimerPaused,
  useSetTimerRunning,
  useTimerPaused,
} from "@/features/countdown-timer/stores/countdown-store";
import { useLastCompletedSession } from "@/features/countdown-timer/stores/session-history-store";
import { clearIntervalIfItExists } from "@/utils/interval";
import { playSound } from "@/utils/sound";
import { getFromLocalStorage, saveToLocalStorage } from "@/utils/storage";
import { useCallback } from "react";

const useStartCountdown = () => {
  const { startEndTicking, stopEndTicking } = useEndTicking();
  const { runInterval } = useCountdownInterval();
  const { calculateNewRemainingSeconds } = useCountdownHelpers();
  const {
    timerEndedWhileAway,
    timerShouldBeTickingOnRefresh,
    timerShouldNotBeActiveOnRefresh,
    handleEndedTimerWhileAway,
  } = useCountdownHelpers();
  const { requestNotificationPermission } = useNotification();

  const timerPaused = useTimerPaused();
  const lastCompletedSession = useLastCompletedSession();
  const activeTimerSnapshot = useActiveTimerSnapshot();
  const setTimerRunning = useSetTimerRunning();
  const setTimerPaused = useSetTimerPaused();
  const setRemainingTimeInSeconds = useSetRemainingTimeInSeconds();

  const {
    timerOnClickSoundEffectRef,
    hasPlayedEndBeepRef,
    timerEndTimeRef,
    timerIntervalRef,
  } = useCountdownContext();

  const startCountdown = useCallback(() => {
    if (!timerPaused || lastCompletedSession) return;
    stopEndTicking();

    // Reset the beep flag so it can play again when this session ends
    hasPlayedEndBeepRef.current = false;

    // Request notification permission so the desktop notification
    // is ready by the time the timer ends
    requestNotificationPermission();
    dispatchTimerCommand({ type: "start" });
  }, [
    timerPaused,
    lastCompletedSession,
    hasPlayedEndBeepRef,
    stopEndTicking,
    requestNotificationPermission,
  ]);

  const startCountdownWithSound = () => {
    if (!timerPaused || lastCompletedSession) return;

    playSound(timerOnClickSoundEffectRef.current);
    startCountdown();
  };

  /**
   * Starts the timer on page load if the timer is
   * not paused or running.
   *
   * @returns {void}
   */
  const startCountdownOnPageLoad = useCallback(() => {
    if (timerShouldNotBeActiveOnRefresh()) {
      const pausedRemainingSeconds = getFromLocalStorage<number>(
        "timerPausedRemainingTime",
      );
      if (pausedRemainingSeconds !== null)
        setRemainingTimeInSeconds(pausedRemainingSeconds);
      return;
    }

    if (!timerEndTimeRef.current) return;

    clearIntervalIfItExists(timerIntervalRef);

    const endTime = timerEndTimeRef.current;
    const remainingSeconds = calculateNewRemainingSeconds(endTime);

    if (timerShouldBeTickingOnRefresh(remainingSeconds)) startEndTicking();

    if (
      timerEndedWhileAway(remainingSeconds) &&
      activeTimerSnapshot?.status === "running"
    ) {
      setTimerPaused(false);
      setTimerRunning(true);
      setRemainingTimeInSeconds(0);
      saveToLocalStorage("timerPausedRemainingTime", null);
      requestNotificationPermission();
      runInterval(endTime);
      return;
    }

    if (timerEndedWhileAway(remainingSeconds))
      return handleEndedTimerWhileAway();

    setTimerPaused(false);
    setTimerRunning(true);
    setRemainingTimeInSeconds(remainingSeconds);
    saveToLocalStorage("timerPausedRemainingTime", null);

    // Request notification permission so the desktop notification
    // is ready by the time the timer ends
    requestNotificationPermission();

    runInterval(endTime);
  }, [
    timerEndTimeRef,
    timerIntervalRef,
    activeTimerSnapshot,
    timerEndedWhileAway,
    timerShouldBeTickingOnRefresh,
    timerShouldNotBeActiveOnRefresh,
    runInterval,
    startEndTicking,
    calculateNewRemainingSeconds,
    handleEndedTimerWhileAway,
    setRemainingTimeInSeconds,
    setTimerPaused,
    setTimerRunning,
    requestNotificationPermission,
  ]);

  return {
    startCountdown,
    startCountdownWithSound,
    startCountdownOnPageLoad,
  };
};

export default useStartCountdown;
