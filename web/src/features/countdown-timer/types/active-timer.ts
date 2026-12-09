import type { CountdownSession } from "@/features/countdown-timer/types/session";

export type ActiveTimerStatus = "idle" | "running" | "paused";
export type StopwatchStatus = "idle" | "running" | "paused" | "stopped";

export type StopwatchState = {
  status: StopwatchStatus;
  elapsedMilliseconds: number;
  segmentStartedAt: string | null;
  resumeOnModeReturn: boolean;
  resumeCountdownOnReturn: boolean;
};

export type ActiveTimerSnapshot = {
  status: ActiveTimerStatus;
  currentSessionType: CountdownSession;
  currentSessionCount: number;
  sessionDurationSeconds: number;
  sessionProgressSeconds: number;
  segmentStartedAt: string | null;
  endsAt: string | null;
  pausedRemainingSeconds: number | null;
  timerRunId: string | null;
  activeRunDurationSeconds: number | null;
  adaptiveBreakOverrideSeconds: number | null;
  stopwatchState?: StopwatchState | null;
  transitionId: string;
  createdAt: string;
  updatedAt: string;
};
