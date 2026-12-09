import {
  useAdaptiveBreakRatio,
  useFocusDuration,
  useIdleReminderDelay,
  useLongBreakDuration,
  useSessionCountLimit,
  useShortBreakDuration,
  useTimerMode,
} from "@/features/countdown-timer/stores/session-store";
import { useTimerSettingsContext } from "@/features/settings/timer/hooks/useTimerSettingsContext";
import toast from "react-hot-toast";
import { useCallback } from "react";

const useHandleReset = () => {
  const focusDuration = useFocusDuration();
  const sessionCountLimit = useSessionCountLimit();
  const shortBreakDuration = useShortBreakDuration();
  const longBreakDuration = useLongBreakDuration();
  const timerMode = useTimerMode();
  const adaptiveBreakRatio = useAdaptiveBreakRatio();
  const idleReminderDelay = useIdleReminderDelay();

  const {
    setDraftFocus,
    setDraftSessionCountLimit,
    setDraftShortBreak,
    setDraftLongBreak,
    setDraftTimerMode,
    setDraftAdaptiveBreakRatio,
    setDraftIdleReminderDelay,
  } = useTimerSettingsContext();

  const handleReset = useCallback(() => {
    setDraftFocus(focusDuration.toString());
    setDraftSessionCountLimit(sessionCountLimit.toString());
    setDraftShortBreak(shortBreakDuration.toString());
    setDraftLongBreak(longBreakDuration.toString());
    setDraftTimerMode(timerMode);
    setDraftAdaptiveBreakRatio(adaptiveBreakRatio.toString());
    setDraftIdleReminderDelay(idleReminderDelay.toString());
    toast.success("Changes discarded");
  }, [
    focusDuration,
    sessionCountLimit,
    shortBreakDuration,
    longBreakDuration,
    timerMode,
    adaptiveBreakRatio,
    idleReminderDelay,
    setDraftFocus,
    setDraftSessionCountLimit,
    setDraftShortBreak,
    setDraftLongBreak,
    setDraftTimerMode,
    setDraftAdaptiveBreakRatio,
    setDraftIdleReminderDelay,
  ]);

  return { handleReset };
};

export default useHandleReset;
