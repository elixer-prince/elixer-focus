import { useTimerSettingsContext } from "@/features/settings/timer/hooks/useTimerSettingsContext";

const ModeContainer = () => {
  const { draftTimerMode, setDraftTimerMode } = useTimerSettingsContext();

  return (
    <div className="w-full">
      <label className="label">
        <span className="label-text">Timer mode</span>
      </label>
      <select
        value={draftTimerMode}
        onChange={(event) => setDraftTimerMode(event.target.value)}
        className="select select-bordered w-full"
      >
        <option value="pomodoro">Pomodoro</option>
        <option value="adaptive">Adaptive</option>
      </select>
    </div>
  );
};

export default ModeContainer;
