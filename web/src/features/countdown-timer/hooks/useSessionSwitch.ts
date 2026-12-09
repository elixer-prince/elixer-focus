import useConfirm from "@/components/confirm/useConfirm";
import { dispatchTimerCommand } from "@/features/countdown-timer/services/timer-coordinator";
import { useLastCompletedSession } from "@/features/countdown-timer/stores/session-history-store";
import { useTimerRunning } from "@/features/countdown-timer/stores/countdown-store";
import { useCurrentSessionType } from "@/features/countdown-timer/stores/session-store";
import usePageTitle from "@/hooks/usePageTitle";

const useSessionSwitch = () => {
  const { resetPageTitle } = usePageTitle();

  const currentSessionType = useCurrentSessionType();
  const lastCompletedSession = useLastCompletedSession();

  const timerRunning = useTimerRunning();
  const confirm = useConfirm();

  const confirmationMessage =
    "Switching sessions will reset the current timer. Do you want to proceed?";

  const switchToFocus = async () => {
    if (currentSessionType === "Focus" || lastCompletedSession) return;

    if (!timerRunning) {
      dispatchTimerCommand({ type: "switch-session", sessionType: "Focus" });
      return resetPageTitle();
    }

    if (
      await confirm({
        message: confirmationMessage,
        confirmLabel: "Switch",
      })
    ) {
      dispatchTimerCommand({ type: "switch-session", sessionType: "Focus" });
      resetPageTitle();
    }
  };

  const switchToShortBreak = async () => {
    if (currentSessionType === "Short Break" || lastCompletedSession) return;

    if (!timerRunning) {
      dispatchTimerCommand({
        type: "switch-session",
        sessionType: "Short Break",
      });
      return resetPageTitle();
    }

    if (
      await confirm({
        message: confirmationMessage,
        confirmLabel: "Switch",
      })
    ) {
      dispatchTimerCommand({
        type: "switch-session",
        sessionType: "Short Break",
      });
      resetPageTitle();
    }
  };

  const switchToLongBreak = async () => {
    if (currentSessionType === "Long Break" || lastCompletedSession) return;

    if (!timerRunning) {
      dispatchTimerCommand({
        type: "switch-session",
        sessionType: "Long Break",
      });
      return resetPageTitle();
    }

    if (
      await confirm({
        message: confirmationMessage,
        confirmLabel: "Switch",
      })
    ) {
      dispatchTimerCommand({
        type: "switch-session",
        sessionType: "Long Break",
      });
      resetPageTitle();
    }
  };

  return {
    switchToFocus,
    switchToShortBreak,
    switchToLongBreak,
  };
};

export default useSessionSwitch;
