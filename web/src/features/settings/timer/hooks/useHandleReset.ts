import {
  useAdaptiveBreakRatio,
  useFocusDuration,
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

  const {
    setDraftFocus,
    setDraftSessionCountLimit,
    setDraftShortBreak,
    setDraftLongBreak,
    setDraftTimerMode,
    setDraftAdaptiveBreakRatio,
  } = useTimerSettingsContext();

  const handleReset = useCallback(() => {
    setDraftFocus(focusDuration.toString());
    setDraftSessionCountLimit(sessionCountLimit.toString());
    setDraftShortBreak(shortBreakDuration.toString());
    setDraftLongBreak(longBreakDuration.toString());
    setDraftTimerMode(timerMode);
    setDraftAdaptiveBreakRatio(adaptiveBreakRatio.toString());
    toast.success("Changes discarded");
  }, [
    focusDuration,
    sessionCountLimit,
    shortBreakDuration,
    longBreakDuration,
    timerMode,
    adaptiveBreakRatio,
    setDraftFocus,
    setDraftSessionCountLimit,
    setDraftShortBreak,
    setDraftLongBreak,
    setDraftTimerMode,
    setDraftAdaptiveBreakRatio,
  ]);

  return { handleReset };
};

export default useHandleReset;
