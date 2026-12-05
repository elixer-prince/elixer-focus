import { Input } from "@/components/ui";
import useValidation from "@/features/settings/timer/hooks/useValidation";
import { useTimerSettingsContext } from "@/features/settings/timer/hooks/useTimerSettingsContext";

const RatioContainer = () => {
  const { isAdaptiveBreakRatioInvalid } = useValidation();
  const { draftAdaptiveBreakRatio, setDraftAdaptiveBreakRatio } =
    useTimerSettingsContext();

  return (
    <Input
      type="number"
      inputSize="lg"
      label="Adaptive break ratio"
      value={draftAdaptiveBreakRatio}
      onChange={(event) => setDraftAdaptiveBreakRatio(event.target.value)}
      error={isAdaptiveBreakRatioInvalid}
      helperText={
        isAdaptiveBreakRatioInvalid
          ? "Enter a value between 0.25 and 0.3333"
          : undefined
      }
      min={0.25}
      max={0.3333}
      step={0.0001}
    />
  );
};

export default RatioContainer;
