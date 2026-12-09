import { useTimerSettingsContext } from "@/features/settings/timer/hooks/useTimerSettingsContext";
import {
  useAdaptiveBreakRatio,
  useFocusDuration,
  useIdleReminderDelay,
  useLongBreakDuration,
  useSessionCountLimit,
  useShortBreakDuration,
  useTimerMode,
} from "@/features/countdown-timer/stores/session-store";
import { useEffect } from "react";

const useInputInitialisation = () => {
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

  useEffect(() => {
    setDraftFocus(focusDuration.toString());
  }, [focusDuration, setDraftFocus]);

  useEffect(() => {
    setDraftSessionCountLimit(sessionCountLimit.toString());
  }, [sessionCountLimit, setDraftSessionCountLimit]);

  useEffect(() => {
    setDraftShortBreak(shortBreakDuration.toString());
  }, [shortBreakDuration, setDraftShortBreak]);

  useEffect(() => {
    setDraftLongBreak(longBreakDuration.toString());
  }, [longBreakDuration, setDraftLongBreak]);

  useEffect(() => {
    setDraftTimerMode(timerMode);
  }, [timerMode, setDraftTimerMode]);

  useEffect(() => {
    setDraftAdaptiveBreakRatio(adaptiveBreakRatio.toString());
  }, [adaptiveBreakRatio, setDraftAdaptiveBreakRatio]);

  useEffect(() => {
    setDraftIdleReminderDelay(idleReminderDelay.toString());
  }, [idleReminderDelay, setDraftIdleReminderDelay]);
};

export default useInputInitialisation;
