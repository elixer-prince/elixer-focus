import { Button } from "@/components/ui";
import DistractionReasonEditor from "@/features/countdown-timer/components/DistractionReasonEditor";
import NotificationStatus, {
  type IdleReminderNotificationStatus,
} from "@/features/countdown-timer/components/NotificationStatus";
import { dispatchTimerCommandWithResult } from "@/features/countdown-timer/services/timer-coordinator";
import {
  useDistractionLogs,
  useIdleReminderProgress,
  useTrackedIntervals,
} from "@/features/countdown-timer/stores/session-history-store";
import { useErrorToast } from "@/hooks/useErrorToast";
import { formatElapsedTime } from "@/utils/formatting";
import { useEffect, useMemo, useState } from "react";
import { MdClose, MdOutlineTimelapse } from "react-icons/md";

const focusPageContent = () => {
  const target =
    document.querySelector<HTMLElement>("main h1") ??
    document.querySelector<HTMLElement>("main");
  if (!target) return;

  const addedTabIndex = !target.hasAttribute("tabindex");
  if (addedTabIndex) target.setAttribute("tabindex", "-1");
  target.focus();
  if (addedTabIndex) {
    target.addEventListener("blur", () => target.removeAttribute("tabindex"), {
      once: true,
    });
  }
};

const IdleDistractionPrompt = ({
  notificationStatus,
}: {
  notificationStatus: IdleReminderNotificationStatus;
}) => {
  const intervals = useTrackedIntervals();
  const logs = useDistractionLogs();
  const reminderProgress = useIdleReminderProgress();
  const { showError } = useErrorToast();
  const [now, setNow] = useState(Date.now());
  const [startingFocus, setStartingFocus] = useState(false);
  const [dismissing, setDismissing] = useState(false);
  const openIdleInterval = useMemo(
    () =>
      intervals.find(
        (interval) => interval.kind === "idle" && interval.endedAt === null,
      ),
    [intervals],
  );
  const intervalId = openIdleInterval?.id;
  const progress = intervalId ? reminderProgress[intervalId] : undefined;
  const isPromptVisible = Boolean(progress?.reminded && !progress.acknowledged);
  const intervalLogs = useMemo(
    () => logs.filter((log) => log.intervalId === intervalId),
    [intervalId, logs],
  );

  useEffect(() => {
    if (!isPromptVisible) return;
    const timerId = window.setInterval(() => setNow(Date.now()), 1_000);
    return () => window.clearInterval(timerId);
  }, [isPromptVisible]);

  if (!openIdleInterval || !intervalId || !progress || !isPromptVisible) {
    return null;
  }

  const elapsedSeconds = Math.max(
    0,
    Math.floor((now - openIdleInterval.startedAt) / 1_000),
  );

  const handleStartFocus = async () => {
    setStartingFocus(true);
    try {
      await notificationStatus.requestNotificationPermission();
      await dispatchTimerCommandWithResult({ type: "start-focus-from-idle" });
      focusPageContent();
    } catch (error) {
      showError(error, { title: "Could not start Focus" });
    } finally {
      setStartingFocus(false);
    }
  };

  const handleDismiss = async () => {
    setDismissing(true);
    try {
      await dispatchTimerCommandWithResult({
        type: "dismiss-idle-reminder",
        intervalId,
      });
      focusPageContent();
    } catch (error) {
      showError(error, { title: "Could not dismiss idle reminder" });
    } finally {
      setDismissing(false);
    }
  };

  return (
    <aside
      id="idle-distraction-prompt"
      aria-labelledby="idle-distraction-prompt-heading"
      className="bg-base-100 border-base-300 rounded-box fixed inset-x-4 bottom-4 z-50 mx-auto max-h-[min(80vh,42rem)] w-auto max-w-xl touch-manipulation overflow-y-auto overscroll-contain border p-5 shadow-xl transition-colors duration-500 sm:inset-x-auto sm:right-6 sm:w-[min(100%-3rem,34rem)]"
      role="region"
    >
      <header className="mb-4 flex items-start justify-between gap-4">
        <div className="flex items-start gap-3">
          <span className="bg-primary/10 text-primary mt-1 grid size-10 shrink-0 place-items-center rounded-full">
            <MdOutlineTimelapse aria-hidden="true" className="size-5" />
          </span>
          <div>
            <h2
              id="idle-distraction-prompt-heading"
              className="text-base-content text-lg font-semibold text-balance"
            >
              What Pulled You Away?
            </h2>
            <p className="text-base-content/70 mt-1 text-sm">
              Idle for{" "}
              <span aria-live="off" className="text-base-content font-medium">
                {formatElapsedTime(elapsedSeconds)}
              </span>
              . Add a reason or return to Focus.
            </p>
          </div>
        </div>
        <Button
          size="sm"
          color="ghost"
          className="min-h-11 min-w-11 p-2"
          onClick={handleDismiss}
          loading={dismissing}
          disabled={startingFocus || dismissing}
          aria-label="Dismiss idle reminder"
        >
          <MdClose aria-hidden="true" className="size-5" />
        </Button>
      </header>

      <div className="border-base-300 rounded-box space-y-4 border p-4">
        <p className="text-base-content/70 text-sm">
          Every selected reason is linked to the full interval. Reason times can
          overlap, so they are not a split of your idle time.
        </p>
        <DistractionReasonEditor
          intervalId={intervalId}
          logs={intervalLogs}
          onSaved={focusPageContent}
          onRemoved={() => {
            const target = document.querySelector<HTMLElement>(
              "#idle-distraction-prompt input[type='checkbox'], #idle-distraction-prompt select, #idle-distraction-prompt textarea",
            );
            target?.focus();
          }}
        />
        <NotificationStatus idleReminderStatus={notificationStatus} />
        <Button
          className="w-full"
          onClick={handleStartFocus}
          loading={startingFocus}
          disabled={startingFocus || dismissing}
        >
          Start Focus
        </Button>
      </div>
    </aside>
  );
};

export default IdleDistractionPrompt;
