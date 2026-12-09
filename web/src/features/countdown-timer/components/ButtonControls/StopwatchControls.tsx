import useStopwatchCommand from "@/features/countdown-timer/hooks/useStopwatchCommand";
import { useStopwatchState } from "@/features/countdown-timer/stores/countdown-store";
import { MdPause, MdPlayArrow, MdReplay, MdStop } from "react-icons/md";

const StopwatchControls = () => {
  const { status } = useStopwatchState();
  const dispatchStopwatchCommand = useStopwatchCommand();

  return (
    <fieldset className="mb-8 flex justify-center gap-4">
      <legend className="sr-only">Stopwatch controls</legend>
      {status === "idle" && (
        <button
          type="button"
          aria-label="Start stopwatch"
          className="btn btn-primary"
          onClick={() => dispatchStopwatchCommand({ type: "stopwatch-start" })}
        >
          <MdPlayArrow aria-hidden="true" size={24} />
          <span className="max-sm:hidden">Start</span>
        </button>
      )}
      {status === "running" && (
        <>
          <button
            type="button"
            aria-label="Pause stopwatch"
            className="btn btn-primary"
            onClick={() =>
              dispatchStopwatchCommand({ type: "stopwatch-pause" })
            }
          >
            <MdPause aria-hidden="true" size={20} />
            <span className="max-sm:hidden">Pause</span>
          </button>
          <button
            type="button"
            aria-label="Stop stopwatch"
            className="btn btn-soft btn-error"
            onClick={() => dispatchStopwatchCommand({ type: "stopwatch-stop" })}
          >
            <MdStop aria-hidden="true" size={24} />
            Stop
          </button>
        </>
      )}
      {status === "paused" && (
        <>
          <button
            type="button"
            aria-label="Resume stopwatch"
            className="btn btn-primary"
            onClick={() =>
              dispatchStopwatchCommand({ type: "stopwatch-resume" })
            }
          >
            <MdPlayArrow aria-hidden="true" size={24} />
            <span className="max-sm:hidden">Resume</span>
          </button>
          <button
            type="button"
            aria-label="Stop stopwatch"
            className="btn btn-soft btn-error"
            onClick={() => dispatchStopwatchCommand({ type: "stopwatch-stop" })}
          >
            <MdStop aria-hidden="true" size={24} />
            Stop
          </button>
          <button
            type="button"
            aria-label="Reset stopwatch"
            className="btn btn-error btn-soft"
            onClick={() =>
              dispatchStopwatchCommand({ type: "stopwatch-reset" })
            }
          >
            <MdReplay aria-hidden="true" size={24} />
            Reset
          </button>
        </>
      )}
      {status === "stopped" && (
        <button
          type="button"
          aria-label="Reset stopwatch"
          className="btn btn-error btn-soft"
          onClick={() => dispatchStopwatchCommand({ type: "stopwatch-reset" })}
        >
          <MdReplay aria-hidden="true" size={24} />
          Reset
        </button>
      )}
    </fieldset>
  );
};

export default StopwatchControls;
