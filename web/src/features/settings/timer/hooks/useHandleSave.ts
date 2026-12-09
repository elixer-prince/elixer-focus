import { useTimerSettingsContext } from "@/features/settings/timer/hooks/useTimerSettingsContext";
import useValidation from "@/features/settings/timer/hooks/useValidation";
import { dispatchTimerCommand } from "@/features/countdown-timer/services/timer-coordinator";
import {
  useAdaptiveBreakOverride,
  useSetRemainingTimeInSeconds,
  useSetStartTimeInMinutes,
  useTimerPaused,
  useTimerRunning,
} from "@/features/countdown-timer/stores/countdown-store";
import {
  useCurrentSessionType,
  useSetAdaptiveBreakRatio,
  useSetFocusDuration,
  useSetLongBreakDuration,
  useSetShortBreakDuration,
  useTimerMode,
} from "@/features/countdown-timer/stores/session-store";
import { convertMinutesToSeconds } from "@/utils/conversion";
import toast from "react-hot-toast";
import { useCallback } from "react";

const useHandleSave = () => {
  const currentSessionType = useCurrentSessionType();
  const setFocusDuration = useSetFocusDuration();
  const setShortBreakDuration = useSetShortBreakDuration();
  const setLongBreakDuration = useSetLongBreakDuration();

  const timerRunning = useTimerRunning();
  const timerPaused = useTimerPaused();
  const timerMode = useTimerMode();
  const adaptiveBreakOverride = useAdaptiveBreakOverride();
  const setStartTimeInMinutes = useSetStartTimeInMinutes();
  const setRemainingTimeInSeconds = useSetRemainingTimeInSeconds();

  const {
    draftFocus,
    draftSessionCountLimit,
    draftShortBreak,
    draftLongBreak,
    draftTimerMode,
    draftAdaptiveBreakRatio,
    draftIdleReminderDelay,
    setDraftFocus,
    setDraftShortBreak,
    setDraftLongBreak,
  } = useTimerSettingsContext();

  const {
    validateAndSet,
    validateSessionCountLimit,
    validateAdaptiveBreakRatio,
    validateIdleReminderDelay,
  } = useValidation();

  const setAdaptiveBreakRatio = useSetAdaptiveBreakRatio();

  const handleSave = useCallback(() => {
    let hasError = false;

    // Validate and convert each draft
    const focusNum = validateAndSet(draftFocus, setDraftFocus, 1);
    const shortBreakNum = validateAndSet(
      draftShortBreak,
      setDraftShortBreak,
      1,
    );
    const longBreakNum = validateAndSet(draftLongBreak, setDraftLongBreak, 5);
    const sessionCountLimit = validateSessionCountLimit(draftSessionCountLimit);
    const ratioNum = validateAdaptiveBreakRatio(draftAdaptiveBreakRatio);
    const idleReminderDelay = validateIdleReminderDelay(draftIdleReminderDelay);
    const isValidMode = ["pomodoro", "adaptive", "stopwatch"].includes(
      draftTimerMode,
    );

    // Check for validation errors
    if (focusNum === null || focusNum < 1) {
      toast.error("Focus duration must be at least 1 minute");
      setDraftFocus("25");
      hasError = true;
    }

    if (shortBreakNum === null || shortBreakNum < 1) {
      toast.error("Short break must be at least 1 minute");
      setDraftShortBreak("5");
      hasError = true;
    }

    if (longBreakNum === null || longBreakNum < 5) {
      toast.error("Long break must be at least 5 minutes");
      setDraftLongBreak("15");
      hasError = true;
    }

    if (sessionCountLimit === null) {
      toast.error(
        "Focus sessions before a long break must be a whole number from 1 to 8",
      );
    }

    if (ratioNum === null) {
      toast.error("Adaptive break ratio must be between 0.25 and 0.3333");
      hasError = true;
    }

    if (idleReminderDelay === null) {
      toast.error(
        "Idle reminder delay must be 5 to 60 minutes in 5 minute steps",
      );
      hasError = true;
    }

    if (!isValidMode) {
      toast.error("Timer mode must be Pomodoro, Adaptive, or Stopwatch");
      hasError = true;
    }

    if (
      hasError ||
      sessionCountLimit === null ||
      ratioNum === null ||
      idleReminderDelay === null
    )
      return;

    // All valid - update session stores (persist middleware handles localStorage)
    setFocusDuration(focusNum!);
    setShortBreakDuration(shortBreakNum!);
    setLongBreakDuration(longBreakNum!);
    setAdaptiveBreakRatio(ratioNum!);
    dispatchTimerCommand({
      type: "set-session-count-limit",
      limit: sessionCountLimit,
    });
    dispatchTimerCommand({
      type: "set-timer-mode",
      mode: draftTimerMode,
    });
    dispatchTimerCommand({
      type: "set-adaptive-break-ratio",
      ratio: ratioNum,
    });
    dispatchTimerCommand({
      type: "set-idle-reminder-delay",
      delay: idleReminderDelay,
    });

    // AUTO-UPDATE TIMER if it's not running
    const isTimerIdle =
      (!timerRunning || timerPaused) &&
      draftTimerMode === timerMode &&
      timerMode !== "stopwatch";

    if (isTimerIdle) {
      // Determine which duration applies to current session
      let newDuration = focusNum!;
      if (currentSessionType === "Short Break")
        // An Adaptive Short Break keeps its computed break length
        newDuration =
          timerMode === "adaptive" && adaptiveBreakOverride !== null
            ? adaptiveBreakOverride
            : shortBreakNum!;
      if (currentSessionType === "Long Break") newDuration = longBreakNum!;

      // Update timer stores
      setStartTimeInMinutes(newDuration);
      setRemainingTimeInSeconds(convertMinutesToSeconds(newDuration));
    }

    toast.success("Timer settings saved successfully!");
  }, [
    currentSessionType,
    draftAdaptiveBreakRatio,
    draftIdleReminderDelay,
    draftFocus,
    draftSessionCountLimit,
    draftShortBreak,
    draftLongBreak,
    draftTimerMode,
    timerRunning,
    timerPaused,
    timerMode,
    adaptiveBreakOverride,
    validateAndSet,
    validateSessionCountLimit,
    validateAdaptiveBreakRatio,
    validateIdleReminderDelay,
    setFocusDuration,
    setShortBreakDuration,
    setLongBreakDuration,
    setAdaptiveBreakRatio,
    setDraftFocus,
    setDraftShortBreak,
    setDraftLongBreak,
    setStartTimeInMinutes,
    setRemainingTimeInSeconds,
  ]);

  return { handleSave };
};

export default useHandleSave;
