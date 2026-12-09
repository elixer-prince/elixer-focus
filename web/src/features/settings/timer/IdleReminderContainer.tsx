import { Input } from "@/components/ui";
import { useTimerSettingsContext } from "@/features/settings/timer/hooks/useTimerSettingsContext";
import useValidation from "@/features/settings/timer/hooks/useValidation";

const IdleReminderContainer = () => {
  const { draftIdleReminderDelay, setDraftIdleReminderDelay } =
    useTimerSettingsContext();
  const { isIdleReminderDelayInvalid } = useValidation();

  return (
    <Input
      type="number"
      inputSize="lg"
      label="Reminder delay (minutes)"
      value={draftIdleReminderDelay}
      onChange={(event) => setDraftIdleReminderDelay(event.target.value)}
      error={isIdleReminderDelayInvalid}
      helperText={
        isIdleReminderDelayInvalid
          ? "Choose 5 to 60 minutes in 5 minute steps"
          : "Count visible awake time without a timer"
      }
      min={5}
      max={60}
      step={5}
      placeholder="15"
    />
  );
};

export default IdleReminderContainer;
