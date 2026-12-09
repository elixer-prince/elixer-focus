import { useTimerSettingsContext } from "@/features/settings/timer/hooks/useTimerSettingsContext";
import {
  useAdaptiveBreakRatio,
  useFocusDuration,
  isValidIdleReminderDelay,
  useIdleReminderDelay,
  useLongBreakDuration,
  useSessionCountLimit,
  useShortBreakDuration,
  useTimerMode,
} from "@/features/countdown-timer/stores/session-store";
import { isValidAdaptiveBreakRatio } from "@elixer-focus/shared/timer";
import { useCallback } from "react";

const useValidation = () => {
  const focusDuration = useFocusDuration();
  const sessionCountLimit = useSessionCountLimit();
  const shortBreakDuration = useShortBreakDuration();
  const longBreakDuration = useLongBreakDuration();
  const timerMode = useTimerMode();
  const adaptiveBreakRatio = useAdaptiveBreakRatio();
  const idleReminderDelay = useIdleReminderDelay();

  const {
    draftFocus,
    draftSessionCountLimit,
    draftShortBreak,
    draftLongBreak,
    draftTimerMode,
    draftAdaptiveBreakRatio,
    draftIdleReminderDelay,
  } = useTimerSettingsContext();

  const validateIdleReminderDelay = useCallback((value: string) => {
    if (value.trim() === "") return null;

    const numValue = Number(value);
    return isValidIdleReminderDelay(numValue) ? numValue : null;
  }, []);

  const isIdleReminderDelayInvalid =
    validateIdleReminderDelay(draftIdleReminderDelay) === null;

  const validateSessionCountLimit = useCallback(
    (value: string): number | null => {
      if (value.trim() === "") return null;

      const numValue = Number(value);
      if (!Number.isInteger(numValue) || numValue < 1 || numValue > 8) {
        return null;
      }

      return numValue;
    },
    [],
  );

  const isSessionCountLimitInvalid =
    validateSessionCountLimit(draftSessionCountLimit) === null;

  const validateAdaptiveBreakRatio = useCallback(
    (value: string): number | null => {
      if (value.trim() === "") return null;

      const numValue = Number(value);
      if (!Number.isFinite(numValue) || !isValidAdaptiveBreakRatio(numValue)) {
        return null;
      }

      return numValue;
    },
    [],
  );

  const isAdaptiveBreakRatioInvalid =
    validateAdaptiveBreakRatio(draftAdaptiveBreakRatio) === null;

  const hasUnsavedChanges: boolean =
    draftFocus !== focusDuration.toString() ||
    draftSessionCountLimit !== sessionCountLimit.toString() ||
    draftShortBreak !== shortBreakDuration.toString() ||
    draftLongBreak !== longBreakDuration.toString() ||
    draftTimerMode !== timerMode ||
    draftAdaptiveBreakRatio !== adaptiveBreakRatio.toString() ||
    draftIdleReminderDelay !== idleReminderDelay.toString();

  // Validation function
  const validateAndSet = useCallback(
    (
      value: string,
      setDraft: (value: string) => void,
      minValue: number = 1,
    ): number | null => {
      emptyInputIfNoValue(value, setDraft);

      const numValue = Number(value);

      // If not a valid number, revert to min value
      if (isNaN(numValue) || !isFinite(numValue)) {
        setDraft(minValue.toString());
        return minValue;
      }

      // If below minimum, set to min but allow typing
      if (numValue < minValue) {
        setDraft(value);
        return null;
      }

      // Valid number
      setDraft(value);
      return numValue;
    },
    [],
  );

  const emptyInputIfNoValue = (
    value: string,
    setDraft: (value: string) => void,
  ) => {
    if (value === "") {
      setDraft("");
      return null;
    }
  };

  return {
    hasUnsavedChanges,
    isSessionCountLimitInvalid,
    isAdaptiveBreakRatioInvalid,
    isIdleReminderDelayInvalid,
    validateAndSet,
    validateSessionCountLimit,
    validateAdaptiveBreakRatio,
    validateIdleReminderDelay,
  };
};

export default useValidation;
