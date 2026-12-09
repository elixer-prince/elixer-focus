import { useTimerSettingsContext } from "@/features/settings/timer/hooks/useTimerSettingsContext";
import type { TimerMode } from "@elixer-focus/shared/timer";

const ModeContainer = () => {
  const { draftTimerMode, setDraftTimerMode } = useTimerSettingsContext();

  return (
    <div className="w-full">
      <label className="label" htmlFor="timer-mode">
        <span className="label-text">Timer mode</span>
      </label>
      <select
        id="timer-mode"
        value={draftTimerMode}
        onChange={(event) => setDraftTimerMode(event.target.value as TimerMode)}
        className="select select-bordered w-full"
      >
        <option value="pomodoro">Pomodoro</option>
        <option value="adaptive">Adaptive</option>
        <option value="stopwatch">Stopwatch</option>
      </select>
    </div>
  );
};

export default ModeContainer;
