import { Button, Modal } from "@/components/ui";
import { dispatchTimerCommand } from "@/features/countdown-timer/services/timer-coordinator";
import { useAttributeSessionOverrun } from "@/features/countdown-timer/stores/session-store";
import FocusContainer from "@/features/settings/timer/FocusContainer";
import IdleReminderContainer from "@/features/settings/timer/IdleReminderContainer";
import ModeContainer from "@/features/settings/timer/ModeContainer";
import RatioContainer from "@/features/settings/timer/RatioContainer";
import useHandleReset from "@/features/settings/timer/hooks/useHandleReset";
import useHandleSave from "@/features/settings/timer/hooks/useHandleSave";
import useTimerSettings from "@/features/settings/timer/hooks/useTimerSettings";
import useValidation from "@/features/settings/timer/hooks/useValidation";
import LongBreakContainer from "@/features/settings/timer/LongBreakContainer";
import SessionCountContainer from "@/features/settings/timer/SessionCountContainer";
import ShortBreakContainer from "@/features/settings/timer/ShortBreakContainer";
import TimerSettingsProvider from "@/features/settings/timer/stores/Provider";
import { useEffect } from "react";
import { useBlocker } from "react-router";

const TimerSettingsContent = () => {
  const { hasUnsavedChanges } = useValidation();
  const { handleSave } = useHandleSave();
  const { handleReset } = useHandleReset();
  const attributeSessionOverrun = useAttributeSessionOverrun();
  useTimerSettings();

  const blocker = useBlocker(hasUnsavedChanges);

  useEffect(() => {
    if (!hasUnsavedChanges) return;

    const handleBeforeUnload = (event: BeforeUnloadEvent) => {
      event.preventDefault();
    };
    window.addEventListener("beforeunload", handleBeforeUnload);
    return () => window.removeEventListener("beforeunload", handleBeforeUnload);
  }, [hasUnsavedChanges]);

  return (
    <section className={"size-full max-w-6xl"}>
      <header className={"mb-8 max-w-3xl"}>
        <h1
          className={
            "text-base-content mb-1 text-2xl font-semibold tracking-tight"
          }
        >
          Timer Settings
        </h1>
        <p className={"text-base-content/70 text-sm sm:text-base"}>
          Choose Pomodoro or Adaptive sessions, or use Stopwatch as a standalone
          timer. Set session durations and choose how many focus sessions happen
          before a long break.
        </p>
      </header>

      <div
        className={"mb-8 grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-4"}
      >
        <div className={"card border-base-300/60 bg-base-200 border shadow-sm"}>
          <div className={"card-body justify-start p-5"}>
            <h2 className={"card-title text-base"}>Mode</h2>
            <p className={"text-base-content/50 mb-2 text-xs"}>
              Choose a session timer or standalone Stopwatch.
            </p>
            <ModeContainer />
          </div>
        </div>

        <div className={"card border-base-300/60 bg-base-200 border shadow-sm"}>
          <div className={"card-body justify-start p-5"}>
            <h2 className={"card-title text-base"}>Focus</h2>
            <p className={"text-base-content/50 mb-2 text-xs"}>
              Duration for focus sessions
            </p>
            <FocusContainer />
          </div>
        </div>

        <div className={"card border-base-300/60 bg-base-200 border shadow-sm"}>
          <div className={"card-body justify-start p-5"}>
            <h2 className={"card-title text-base"}>Short Break</h2>
            <p className={"text-base-content/50 mb-2 text-xs"}>
              Duration between focus sessions
            </p>
            <ShortBreakContainer />
          </div>
        </div>

        <div className={"card border-base-300/60 bg-base-200 border shadow-sm"}>
          <div className={"card-body justify-start p-5"}>
            <h2 className={"card-title text-base"}>Long Break</h2>
            <p className={"text-base-content/50 mb-2 text-xs"}>
              Extended break after completing a cycle
            </p>
            <LongBreakContainer />
          </div>
        </div>

        <div className={"card border-base-300/60 bg-base-200 border shadow-sm"}>
          <div className={"card-body justify-start p-5"}>
            <h2 className={"card-title text-base"}>Adaptive break ratio</h2>
            <p className={"text-base-content/50 mb-2 text-xs"}>
              Fraction of actual focus used for the break in Adaptive mode
            </p>
            <RatioContainer />
          </div>
        </div>

        <div className={"card border-base-300/60 bg-base-200 border shadow-sm"}>
          <div className={"card-body justify-start p-5"}>
            <h2 className={"card-title text-base"}>Focus Cycle</h2>
            <p className={"text-base-content/50 mb-2 text-xs"}>
              Sessions before a long break
            </p>
            <SessionCountContainer />
          </div>
        </div>

        <div className={"card border-base-300/60 bg-base-200 border shadow-sm"}>
          <div className={"card-body justify-start p-5"}>
            <h2 className={"card-title text-base"}>Idle reminder</h2>
            <p className={"text-base-content/50 mb-2 text-xs"}>
              Choose how long to spend in the app before a reminder to start a
              timer.
            </p>
            <IdleReminderContainer />
          </div>
        </div>
      </div>

      <section className="card border-base-300/60 bg-base-200 mb-8 border shadow-sm">
        <div className="card-body p-5">
          <h2 className="card-title text-base">Session overrun</h2>
          <p className="text-base-content/50 text-sm">
            Choose whether time after a session ends is tracked as overrun or
            idle time while reflection is open.
          </p>
          <label className="label mt-2 min-h-11 cursor-pointer justify-start gap-3">
            <input
              type="checkbox"
              className="toggle toggle-primary"
              checked={attributeSessionOverrun}
              onChange={(event) =>
                dispatchTimerCommand({
                  type: "set-overrun-attribution",
                  enabled: event.target.checked,
                })
              }
            />
            <span className="label-text">Track overrun time</span>
          </label>
        </div>
      </section>

      <div className={"flex flex-col gap-3 sm:flex-row sm:items-center"}>
        <div className={"flex gap-3"}>
          <Button
            type="button"
            color="primary"
            className="min-h-11"
            onClick={handleSave}
            disabled={!hasUnsavedChanges}
          >
            Save changes
          </Button>
          {hasUnsavedChanges && (
            <Button
              type="button"
              color="ghost"
              className="min-h-11"
              onClick={handleReset}
            >
              Reset
            </Button>
          )}
        </div>
        {hasUnsavedChanges && (
          <p className={"text-warning text-sm"}>You have unsaved changes</p>
        )}
      </div>

      <Modal
        isOpen={blocker.state === "blocked"}
        onClose={() => {
          if (blocker.state === "blocked") blocker.reset();
        }}
        title="Unsaved changes"
        showCloseButton={false}
        size="sm"
      >
        <p className={"text-base-content/70 text-sm"}>
          You have unsaved timer settings. Leave this page without saving?
        </p>
        <div className={"modal-action"}>
          <Button
            type="button"
            color="ghost"
            className="min-h-11"
            onClick={() => {
              if (blocker.state === "blocked") blocker.reset();
            }}
          >
            Stay
          </Button>
          <Button
            type="button"
            color="primary"
            className="min-h-11"
            onClick={() => {
              if (blocker.state === "blocked") blocker.proceed();
            }}
          >
            Leave anyway
          </Button>
        </div>
      </Modal>
    </section>
  );
};

const TimerSettings = () => {
  return (
    <TimerSettingsProvider>
      <TimerSettingsContent />
    </TimerSettingsProvider>
  );
};

export default TimerSettings;
