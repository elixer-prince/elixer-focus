import TimerSettingsContext from "@/features/settings/timer/stores/Context";
import {
  useAdaptiveBreakRatio,
  useFocusDuration,
  useLongBreakDuration,
  useSessionCountLimit,
  useShortBreakDuration,
  useTimerMode,
} from "@/features/countdown-timer/stores/session-store";
import type { TimerMode } from "@elixer-focus/shared/timer";
import { type PropsWithChildren, useMemo, useState } from "react";

const TimerSettingsProvider = ({ children }: PropsWithChildren) => {
  const focusDuration = useFocusDuration();
  const sessionCountLimit = useSessionCountLimit();
  const shortBreakDuration = useShortBreakDuration();
  const longBreakDuration = useLongBreakDuration();
  const timerMode = useTimerMode();
  const adaptiveBreakRatio = useAdaptiveBreakRatio();

  const [draftFocus, setDraftFocus] = useState<string>(
    focusDuration.toString(),
  );
  const [draftSessionCountLimit, setDraftSessionCountLimit] = useState<string>(
    sessionCountLimit.toString(),
  );
  const [draftShortBreak, setDraftShortBreak] = useState<string>(
    shortBreakDuration.toString(),
  );
  const [draftLongBreak, setDraftLongBreak] = useState<string>(
    longBreakDuration.toString(),
  );
  const [draftTimerMode, setDraftTimerMode] = useState<TimerMode>(timerMode);
  const [draftAdaptiveBreakRatio, setDraftAdaptiveBreakRatio] =
    useState<string>(adaptiveBreakRatio.toString());

  const contextValues = useMemo(
    () => ({
      draftFocus,
      draftSessionCountLimit,
      draftShortBreak,
      draftLongBreak,
      draftTimerMode,
      draftAdaptiveBreakRatio,
      setDraftFocus,
      setDraftSessionCountLimit,
      setDraftShortBreak,
      setDraftLongBreak,
      setDraftTimerMode,
      setDraftAdaptiveBreakRatio,
    }),
    [
      draftFocus,
      draftSessionCountLimit,
      draftShortBreak,
      draftLongBreak,
      draftTimerMode,
      draftAdaptiveBreakRatio,
      setDraftFocus,
      setDraftSessionCountLimit,
      setDraftShortBreak,
      setDraftLongBreak,
      setDraftTimerMode,
      setDraftAdaptiveBreakRatio,
    ],
  );

  return (
    <TimerSettingsContext.Provider value={contextValues}>
      {children}
    </TimerSettingsContext.Provider>
  );
};

export default TimerSettingsProvider;
