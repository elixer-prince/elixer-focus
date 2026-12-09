import useCountdownContext from "@/features/countdown-timer/hooks/useCountdownContext";
import {
  dispatchTimerCommand,
  type TimerCoordinatorCommand,
} from "@/features/countdown-timer/services/timer-coordinator";
import { playSound } from "@/utils/sound";
import { useCallback } from "react";

export type StopwatchCommand = Extract<
  TimerCoordinatorCommand,
  { type: `stopwatch-${string}` }
>;

const useStopwatchCommand = () => {
  const {
    timerOnClickSoundEffectRef,
    timerOffClickSoundEffectRef,
    resetTimerSoundEffectRef,
  } = useCountdownContext();

  return useCallback(
    (command: StopwatchCommand) => {
      const sound =
        command.type === "stopwatch-pause"
          ? timerOffClickSoundEffectRef.current
          : command.type === "stopwatch-stop" ||
              command.type === "stopwatch-reset"
            ? resetTimerSoundEffectRef.current
            : timerOnClickSoundEffectRef.current;

      playSound(sound);
      dispatchTimerCommand(command);
    },
    [
      timerOnClickSoundEffectRef,
      timerOffClickSoundEffectRef,
      resetTimerSoundEffectRef,
    ],
  );
};

export default useStopwatchCommand;
