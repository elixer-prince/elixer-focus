import type { Dispatch, SetStateAction } from "react";
import type { TimerMode } from "@elixer-focus/shared/timer";

export type TimerSettingsType = {
  draftFocus: string;
  draftSessionCountLimit: string;
  draftShortBreak: string;
  draftLongBreak: string;
  draftTimerMode: TimerMode;
  draftAdaptiveBreakRatio: string;
  draftIdleReminderDelay: string;
  setDraftFocus: Dispatch<SetStateAction<string>>;
  setDraftSessionCountLimit: Dispatch<SetStateAction<string>>;
  setDraftShortBreak: Dispatch<SetStateAction<string>>;
  setDraftLongBreak: Dispatch<SetStateAction<string>>;
  setDraftTimerMode: Dispatch<SetStateAction<TimerMode>>;
  setDraftAdaptiveBreakRatio: Dispatch<SetStateAction<string>>;
  setDraftIdleReminderDelay: Dispatch<SetStateAction<string>>;
};
