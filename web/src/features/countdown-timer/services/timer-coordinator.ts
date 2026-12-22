import { format } from "date-fns";
import {
  createIdleStopwatchState,
  useCountdownTimerStore,
  type StopwatchState,
} from "@/features/countdown-timer/stores/countdown-store";
import {
  useSessionHistoryStore,
  type IdleReminderProgress,
} from "@/features/countdown-timer/stores/session-history-store";
import type {
  DistractionLogChanges,
  DistractionReasonInput,
} from "@/features/countdown-timer/types/distraction-log";
import {
  isValidIdleReminderDelay,
  useSessionStore,
} from "@/features/countdown-timer/stores/session-store";
import { useSleepScheduleStore } from "@/features/sleep-schedule/stores/sleep-schedule-store";
import { getAwakeMilliseconds } from "@/features/countdown-timer/utils/idle-reminder";
import type { ActiveTimerSnapshot } from "@/features/countdown-timer/types/active-timer";
import type { CountdownSession } from "@/features/countdown-timer/types/session";
import { getTrackedIntervalElapsedSeconds } from "@/features/countdown-timer/utils/tracked-intervals";
import { createStableTimerTransitionId } from "@/features/countdown-timer/utils/timer-identities";
import { getStopwatchElapsedMilliseconds } from "@/features/countdown-timer/utils/stopwatch";
import { useJournalStore } from "@/features/journal/stores/journal-store";
import { convertMinutesToSeconds } from "@/utils/conversion";
import { getFromLocalStorage, saveToLocalStorage } from "@/utils/storage";
import {
  computeAdaptiveBreak,
  isValidAdaptiveBreakRatio,
  isValidSessionCountLimit,
  type TimerMode,
} from "@elixer-focus/shared/timer";

const LOCK_NAME = "elixer-focus-timer-coordinator";
const CHANNEL_NAME = "elixer-focus-timer";

export type TimerCoordinatorCommand =
  | { type: "start"; transitionId?: string }
  | { type: "pause"; transitionId?: string }
  | { type: "reset"; transitionId?: string }
  | { type: "skip"; transitionId?: string }
  | {
      type: "switch-session";
      sessionType: CountdownSession;
      transitionId?: string;
    }
  | { type: "set-overrun-attribution"; enabled: boolean }
  | { type: "set-session-count-limit"; limit: number }
  | { type: "set-idle-reminder-delay"; delay: number }
  | {
      type: "report-idle-reminder-time";
      intervalId: string;
      tabId: string;
      fromAt: number;
      toAt: number;
      isHidden: boolean;
    }
  | {
      type: "attempt-idle-reminder-notification";
      intervalId: string;
      tabId: string;
    }
  | {
      type: "save-distraction-logs";
      intervalId: string;
      reasons: DistractionReasonInput[];
    }
  | {
      type: "edit-distraction-log";
      logId: string;
      changes: DistractionLogChanges;
    }
  | { type: "remove-distraction-log"; logId: string }
  | { type: "dismiss-idle-reminder"; intervalId: string }
  | { type: "start-focus-from-idle"; transitionId?: string }
  | { type: "set-timer-mode"; mode: TimerMode }
  | { type: "stopwatch-start" }
  | { type: "stopwatch-pause" }
  | { type: "stopwatch-resume" }
  | { type: "stopwatch-stop" }
  | { type: "stopwatch-reset" }
  | { type: "set-adaptive-break-ratio"; ratio: number }
  | { type: "end-focus"; transitionId?: string }
  | {
      type: "timer-ended";
      endTime: number;
      timerRunId: string;
      transitionId: string;
    }
  | { type: "restore-active-timer"; snapshot: ActiveTimerSnapshot }
  | { type: "reflection-draft"; draft: string }
  | {
      type: "resolve-reflection";
      sessionId: string;
      draft: string;
      save: boolean;
      mood: string | null;
      imageUrls: string[];
      emoji: string | null;
      transitionId?: string;
    };

type TimerSnapshot = {
  timerRunning: boolean;
  timerPaused: boolean;
  remainingTimeInSeconds: number;
  sessionProgressInSeconds: number;
  timerEndTime: number | null;
  timerPausedRemainingTime: number | null;
  adaptiveBreakOverride: number | null;
  currentSessionType: CountdownSession;
  currentSessionCount: number;
  activeTimerSnapshot: ActiveTimerSnapshot | null;
  stopwatchState?: StopwatchState;
};

type TimerCoordinatorMessage =
  | { type: "command"; command: TimerCoordinatorCommand; requestId?: string }
  | { type: "command-result"; requestId: string; error?: string }
  | { type: "request-state" }
  | { type: "idle-reminder"; event: IdleReminderEvent }
  | { type: "state"; snapshot: TimerSnapshot };

export type IdleReminderEvent = {
  intervalId: string;
  targetTabId: string;
  attemptNotification: boolean;
};

type QueuedCommand = {
  command: TimerCoordinatorCommand;
  requestId?: string;
};

type PendingRestore = {
  transitionId: string;
  commandCompleted: boolean;
  stateApplied: boolean;
  resolve: () => void;
  reject: (error: Error) => void;
  timeout: ReturnType<typeof setTimeout>;
};

export type TimerCoordinatorStatus = {
  ready: boolean;
  supported: boolean;
  isCoordinator: boolean;
};

const defaultStatus: TimerCoordinatorStatus = {
  ready: false,
  supported: true,
  isCoordinator: false,
};

let coordinatorStatus = defaultStatus;
let activeCoordinator: {
  channel: BroadcastChannel | null;
  disposed: boolean;
  isOwner: boolean;
  releaseLock: (() => void) | null;
  queuedCommands: QueuedCommand[];
  commandQueue: Promise<void>;
} | null = null;
const listeners = new Set<() => void>();
const idleReminderListeners = new Set<(event: IdleReminderEvent) => void>();
const pendingRestores = new Map<string, PendingRestore>();
const pendingCommandResults = new Map<
  string,
  {
    resolve: () => void;
    reject: (error: Error) => void;
    timeout: ReturnType<typeof setTimeout>;
  }
>();
const RESTORE_TIMEOUT_MS = 15_000;

const updateStatus = (status: TimerCoordinatorStatus) => {
  coordinatorStatus = status;
  listeners.forEach((listener) => listener());
};

const rejectPendingRestore = (requestId: string, error: Error) => {
  const pending = pendingRestores.get(requestId);
  if (!pending) return;
  clearTimeout(pending.timeout);
  pendingRestores.delete(requestId);
  pending.reject(error);
};

const completePendingRestore = (requestId: string) => {
  const pending = pendingRestores.get(requestId);
  if (!pending || !pending.commandCompleted || !pending.stateApplied) return;
  clearTimeout(pending.timeout);
  pendingRestores.delete(requestId);
  pending.resolve();
};

const settlePendingCommandResult = (requestId: string, error?: Error) => {
  const pending = pendingCommandResults.get(requestId);
  if (!pending) return;
  clearTimeout(pending.timeout);
  pendingCommandResults.delete(requestId);
  if (error) pending.reject(error);
  else pending.resolve();
};

const markRestoreStateApplied = (transitionId: string | undefined) => {
  if (!transitionId) return;
  pendingRestores.forEach((pending, requestId) => {
    if (pending.transitionId !== transitionId) return;
    pending.stateApplied = true;
    completePendingRestore(requestId);
  });
};

const rejectPendingRestoresForTransition = (
  transitionId: string | undefined,
  error: Error,
) => {
  if (!transitionId) return;
  pendingRestores.forEach((pending, requestId) => {
    if (pending.transitionId === transitionId) {
      rejectPendingRestore(requestId, error);
    }
  });
};

export const getTimerCoordinatorStatus = () => coordinatorStatus;

export const subscribeToTimerCoordinator = (listener: () => void) => {
  listeners.add(listener);
  return () => listeners.delete(listener);
};

export const subscribeToIdleReminder = (
  listener: (event: IdleReminderEvent) => void,
) => {
  idleReminderListeners.add(listener);
  return () => {
    idleReminderListeners.delete(listener);
  };
};

const publishIdleReminder = (event: IdleReminderEvent) => {
  activeCoordinator?.channel?.postMessage({
    type: "idle-reminder",
    event,
  } satisfies TimerCoordinatorMessage);
  idleReminderListeners.forEach((listener) => listener(event));
};

const getSnapshot = (): TimerSnapshot => {
  const timer = useCountdownTimerStore.getState();
  return {
    timerRunning: timer.timerRunning,
    timerPaused: timer.timerPaused,
    remainingTimeInSeconds: timer.remainingTimeInSeconds,
    sessionProgressInSeconds: timer.sessionProgressInSeconds,
    timerEndTime: getFromLocalStorage<number>("timerEndTime"),
    timerPausedRemainingTime: getFromLocalStorage<number>(
      "timerPausedRemainingTime",
    ),
    adaptiveBreakOverride: timer.adaptiveBreakOverride,
    currentSessionType: useSessionStore.getState().currentSessionType,
    currentSessionCount: useSessionStore.getState().currentSessionCount,
    activeTimerSnapshot: timer.activeTimerSnapshot,
    stopwatchState: timer.stopwatchState,
  };
};

export const broadcastTimerState = () => {
  if (!activeCoordinator?.isOwner || !activeCoordinator.channel) return;
  activeCoordinator.channel.postMessage({
    type: "state",
    snapshot: getSnapshot(),
  } satisfies TimerCoordinatorMessage);
};

const getDurationForSession = (sessionType: CountdownSession) => {
  const session = useSessionStore.getState();
  const timer = useCountdownTimerStore.getState();
  if (session.timerMode === "adaptive" && sessionType === "Short Break") {
    const override = timer.adaptiveBreakOverride;
    if (override !== null) return override;
  }
  switch (sessionType) {
    case "Short Break":
      return session.shortBreakDuration;
    case "Long Break":
      return session.longBreakDuration;
    default:
      return session.focusDuration;
  }
};

const resetTimerForSession = (
  sessionType: CountdownSession,
  at: number,
  startIdle: boolean,
  transitionId?: string,
) => {
  const timer = useCountdownTimerStore.getState();
  const duration = getDurationForSession(sessionType);
  timer.setTimerRunning(false);
  timer.setTimerPaused(true);
  timer.setStartTimeInMinutes(duration);
  timer.setRemainingTimeInSeconds(convertMinutesToSeconds(duration));
  timer.resetSessionProgressInSeconds();
  timer.clearTimerRun();
  saveToLocalStorage("timerEndTime", null);
  saveToLocalStorage("timerPausedRemainingTime", null);

  // The override carries the computed Adaptive break for the whole Short
  // Break session. It is cleared once the timer moves on to any other
  // session so idle sync, reloads, and other tabs keep the break length.
  if (sessionType !== "Short Break") {
    timer.clearAdaptiveBreakOverride();
  }

  if (startIdle) {
    useSessionHistoryStore.getState().startIdleInterval(at, transitionId);
  }
};

const advanceSession = (
  at: number,
  startIdle: boolean,
  transitionId?: string,
) => {
  const session = useSessionStore.getState();
  let nextSession: CountdownSession;

  if (session.timerMode === "adaptive") {
    switch (session.currentSessionType) {
      case "Short Break":
      case "Long Break":
        nextSession = "Focus";
        break;
      default:
        nextSession = "Short Break";
        break;
    }
  } else {
    switch (session.currentSessionType) {
      case "Short Break":
      case "Long Break":
        nextSession = "Focus";
        if (session.currentSessionType === "Long Break")
          session.resetCurrentSessionCount();
        break;
      default:
        if (session.currentSessionCount + 1 >= session.sessionCountLimit) {
          nextSession = "Long Break";
          session.resetCurrentSessionCount();
        } else {
          nextSession = "Short Break";
          session.incrementCurrentSessionCount();
        }
    }
  }

  session.setCurrentSessionType(nextSession);
  resetTimerForSession(nextSession, at, startIdle, transitionId);
};

const saveReflection = (
  sessionId: string,
  draft: string,
  mood: string | null,
  imageUrls: string[],
  emoji: string | null = null,
) => {
  const session = useSessionHistoryStore
    .getState()
    .sessions.find((item) => item.id === sessionId);
  if (!session || !draft.trim()) return;

  const journal = useJournalStore.getState();
  const date = format(new Date(session.completedAt), "yyyy-MM-dd");
  const entry = journal.getEntryByDate(date) ?? journal.saveEntry(date, "");
  journal.createNote(
    entry.id,
    `Reflection: ${session.sessionType}`,
    draft.trim(),
    "reflection",
    session.id,
    mood,
    imageUrls,
    emoji,
  );
};

const updateLocalActiveTimerSnapshot = (
  now: number,
  transitionId: string = crypto.randomUUID(),
) => {
  const timer = useCountdownTimerStore.getState();
  const session = useSessionStore.getState();
  const previous = timer.activeTimerSnapshot;
  const endTime = getFromLocalStorage<number>("timerEndTime");
  const pausedRemaining = getFromLocalStorage<number>(
    "timerPausedRemainingTime",
  );
  const status =
    !timer.timerPaused && (timer.timerRunning || timer.timerRunId !== null)
      ? "running"
      : timer.timerRunId !== null
        ? "paused"
        : "idle";
  const sessionDurationSeconds = convertMinutesToSeconds(
    timer.startTimeInMinutes,
  );
  const activeRunDurationSeconds =
    status === "idle"
      ? null
      : (timer.activeRunDurationInSeconds ?? sessionDurationSeconds);
  const timerRunId =
    status === "idle" ? null : (timer.timerRunId ?? crypto.randomUUID());

  if (
    status !== "idle" &&
    (timer.timerRunId === null || timer.activeRunDurationInSeconds === null)
  ) {
    timer.setTimerRun(timerRunId!, activeRunDurationSeconds!);
  }

  const snapshot: ActiveTimerSnapshot = {
    status,
    currentSessionType: session.currentSessionType,
    currentSessionCount: session.currentSessionCount,
    sessionDurationSeconds,
    sessionProgressSeconds: timer.sessionProgressInSeconds,
    segmentStartedAt: status === "running" ? new Date(now).toISOString() : null,
    endsAt:
      status === "running"
        ? new Date(
            endTime ?? now + timer.remainingTimeInSeconds * 1_000,
          ).toISOString()
        : null,
    pausedRemainingSeconds:
      status === "paused"
        ? (pausedRemaining ?? timer.remainingTimeInSeconds)
        : null,
    timerRunId,
    activeRunDurationSeconds,
    adaptiveBreakOverrideSeconds:
      timer.adaptiveBreakOverride === null
        ? null
        : convertMinutesToSeconds(timer.adaptiveBreakOverride),
    stopwatchState: timer.stopwatchState,
    transitionId,
    createdAt: previous?.createdAt ?? new Date(now).toISOString(),
    updatedAt: new Date(now).toISOString(),
  };

  if (previous) {
    const previousState = { ...previous, updatedAt: "" };
    const nextState = { ...snapshot, updatedAt: "" };
    if (JSON.stringify(previousState) === JSON.stringify(nextState)) return;
  }

  useCountdownTimerStore.setState({ activeTimerSnapshot: snapshot });
};

const applyActiveTimerSnapshot = (snapshot: ActiveTimerSnapshot) => {
  const now = Date.now();
  const endsAt = snapshot.endsAt === null ? null : Date.parse(snapshot.endsAt);
  const remainingTimeInSeconds =
    snapshot.status === "running"
      ? Math.max(0, Math.round(((endsAt ?? now) - now) / 1_000))
      : snapshot.status === "paused"
        ? (snapshot.pausedRemainingSeconds ?? 0)
        : Math.max(
            0,
            snapshot.sessionDurationSeconds - snapshot.sessionProgressSeconds,
          );

  useCountdownTimerStore.setState({
    timerRunning: snapshot.status === "running",
    timerPaused: snapshot.status !== "running",
    remainingTimeInSeconds,
    startTimeInMinutes: snapshot.sessionDurationSeconds / 60,
    sessionProgressInSeconds: snapshot.sessionProgressSeconds,
    timerRunId: snapshot.timerRunId,
    activeRunDurationInSeconds: snapshot.activeRunDurationSeconds,
    adaptiveBreakOverride:
      snapshot.adaptiveBreakOverrideSeconds === null
        ? null
        : snapshot.adaptiveBreakOverrideSeconds / 60,
    stopwatchState: snapshot.stopwatchState ?? createIdleStopwatchState(),
    activeTimerSnapshot: snapshot,
  });
  useSessionStore.setState({
    currentSessionType: snapshot.currentSessionType,
    currentSessionCount: snapshot.currentSessionCount,
  });
  saveToLocalStorage(
    "timerEndTime",
    snapshot.status === "running" ? endsAt : null,
  );
  saveToLocalStorage(
    "timerPausedRemainingTime",
    snapshot.status === "paused" ? snapshot.pausedRemainingSeconds : null,
  );
};

const pauseCountdownForStopwatch = (now: number) => {
  const timer = useCountdownTimerStore.getState();
  const countdownWasRunning = timer.timerRunning && !timer.timerPaused;

  if (countdownWasRunning) {
    const endTime = getFromLocalStorage<number>("timerEndTime");
    const remainingTime =
      endTime === null
        ? timer.remainingTimeInSeconds
        : Math.max(0, Math.round((endTime - now) / 1_000));
    timer.setRemainingTimeInSeconds(remainingTime);
    timer.setTimerPaused(true);
    saveToLocalStorage("timerEndTime", null);
    saveToLocalStorage("timerPausedRemainingTime", remainingTime);
  }

  return countdownWasRunning;
};

const resumeCountdownAfterStopwatch = (now: number) => {
  const timer = useCountdownTimerStore.getState();
  if (timer.timerRunId === null) return false;

  const remainingTime =
    getFromLocalStorage<number>("timerPausedRemainingTime") ??
    timer.remainingTimeInSeconds;
  timer.setRemainingTimeInSeconds(remainingTime);
  timer.setTimerRunning(true);
  timer.setTimerPaused(false);
  saveToLocalStorage("timerEndTime", now + remainingTime * 1_000);
  saveToLocalStorage("timerPausedRemainingTime", null);
  return true;
};

const reconcileSessionTypeForMode = (
  mode: TimerMode,
  now: number,
  transitionId: string,
) => {
  const session = useSessionStore.getState();
  const timer = useCountdownTimerStore.getState();
  // Adaptive has no Long Break session. An idle leftover Long Break becomes
  // Focus; a running or paused one is left alone and advanceSession moves
  // the timer to Focus when it ends.
  if (
    mode !== "adaptive" ||
    session.currentSessionType !== "Long Break" ||
    timer.timerRunId !== null
  ) {
    return;
  }
  session.setCurrentSessionType("Focus");
  resetTimerForSession("Focus", now, false, transitionId);
};

const setTimerMode = (mode: TimerMode, now: number, transitionId: string) => {
  const session = useSessionStore.getState();
  const previousMode = session.timerMode;
  if (previousMode === mode) return;

  const timer = useCountdownTimerStore.getState();
  const history = useSessionHistoryStore.getState();

  if (mode === "stopwatch") {
    const resumeCountdownOnReturn = pauseCountdownForStopwatch(now);
    const stopwatchState = timer.stopwatchState;
    const resumeStopwatch =
      stopwatchState.status === "paused" && stopwatchState.resumeOnModeReturn;
    timer.setStopwatchState({
      ...stopwatchState,
      status: resumeStopwatch ? "running" : stopwatchState.status,
      segmentStartedAt: resumeStopwatch
        ? new Date(now).toISOString()
        : stopwatchState.segmentStartedAt,
      resumeOnModeReturn: resumeStopwatch
        ? false
        : stopwatchState.resumeOnModeReturn,
      resumeCountdownOnReturn,
    });
    session.setTimerMode(mode);
    history.closeTrackedIntervals(now);
    updateLocalActiveTimerSnapshot(now, transitionId);
    return;
  }

  if (previousMode === "stopwatch") {
    const stopwatchState = timer.stopwatchState;
    const stopwatchWasRunning = stopwatchState.status === "running";
    const resumeCountdown =
      stopwatchState.resumeCountdownOnReturn && timer.timerRunId !== null;
    timer.setStopwatchState({
      ...stopwatchState,
      status: stopwatchWasRunning ? "paused" : stopwatchState.status,
      elapsedMilliseconds: stopwatchWasRunning
        ? getStopwatchElapsedMilliseconds(stopwatchState, now)
        : stopwatchState.elapsedMilliseconds,
      segmentStartedAt: stopwatchWasRunning
        ? null
        : stopwatchState.segmentStartedAt,
      resumeOnModeReturn: stopwatchWasRunning,
      resumeCountdownOnReturn: false,
    });
    session.setTimerMode(mode);
    reconcileSessionTypeForMode(mode, now, transitionId);
    const countdownResumed = resumeCountdown
      ? resumeCountdownAfterStopwatch(now)
      : false;
    history.initializeTracking(
      now,
      countdownResumed,
      session.attributeSessionOverrun,
      transitionId,
    );
    updateLocalActiveTimerSnapshot(now, transitionId);
    return;
  }

  session.setTimerMode(mode);
  reconcileSessionTypeForMode(mode, now, transitionId);
};

const applyIdleReminderReport = (
  command: Extract<
    TimerCoordinatorCommand,
    { type: "report-idle-reminder-time" }
  >,
) => {
  if (
    !command.intervalId ||
    !command.tabId ||
    !Number.isFinite(command.fromAt) ||
    !Number.isFinite(command.toAt) ||
    command.toAt <= command.fromAt
  ) {
    return;
  }

  const history = useSessionHistoryStore.getState();
  const interval = history.trackedIntervals.find(
    (trackedInterval) =>
      trackedInterval.id === command.intervalId &&
      trackedInterval.kind === "idle" &&
      trackedInterval.endedAt === null,
  );
  if (!interval) return;

  const existingProgress = history.idleReminderProgress[interval.id];
  if (existingProgress?.acknowledged) return;

  const intervalProgress = Number.isFinite(existingProgress?.accountedThrough)
    ? existingProgress.accountedThrough
    : interval.startedAt;
  const fromAt = Math.max(command.fromAt, interval.startedAt, intervalProgress);
  const toAt = Math.min(command.toAt, Date.now());
  if (toAt <= fromAt) {
    if (command.isHidden) {
      applyIdleReminderNotificationAttempt(interval.id, command.tabId);
    }
    return;
  }

  const timer = useCountdownTimerStore.getState();
  const eligible =
    !(timer.timerRunning && !timer.timerPaused) &&
    timer.stopwatchState.status !== "running";
  const awakeMilliseconds = eligible
    ? getAwakeMilliseconds(
        fromAt,
        toAt,
        useSleepScheduleStore.getState().settings,
        interval.startedAt,
      )
    : 0;
  const accumulatedAwakeMilliseconds =
    (Number.isFinite(existingProgress?.accumulatedAwakeMilliseconds)
      ? existingProgress.accumulatedAwakeMilliseconds
      : 0) + awakeMilliseconds;
  const session = useSessionStore.getState();
  const reminded =
    existingProgress?.reminded === true ||
    (eligible &&
      isValidIdleReminderDelay(session.idleReminderDelay) &&
      accumulatedAwakeMilliseconds >= session.idleReminderDelay * 60_000);
  const attemptNotification =
    reminded &&
    command.isHidden &&
    existingProgress?.notificationAttempted !== true;
  const progress: IdleReminderProgress = {
    accumulatedAwakeMilliseconds,
    accountedThrough: toAt,
    reminded,
    acknowledged: existingProgress?.acknowledged ?? false,
    notificationAttempted:
      existingProgress?.notificationAttempted === true || attemptNotification,
  };

  history.setIdleReminderProgress(interval.id, progress);
  if ((reminded && !existingProgress?.reminded) || attemptNotification) {
    broadcastTimerState();
    publishIdleReminder({
      intervalId: interval.id,
      targetTabId: command.tabId,
      attemptNotification,
    });
  }
};

const applyIdleReminderNotificationAttempt = (
  intervalId: string,
  tabId: string,
) => {
  const history = useSessionHistoryStore.getState();
  const interval = history.trackedIntervals.find(
    (trackedInterval) =>
      trackedInterval.id === intervalId &&
      trackedInterval.kind === "idle" &&
      trackedInterval.endedAt === null,
  );
  if (!interval) return;

  const progress = history.idleReminderProgress[intervalId];
  if (
    !progress?.reminded ||
    progress.acknowledged ||
    progress.notificationAttempted
  ) {
    return;
  }

  history.setIdleReminderProgress(intervalId, {
    ...progress,
    notificationAttempted: true,
  });
  broadcastTimerState();
  publishIdleReminder({
    intervalId,
    targetTabId: tabId,
    attemptNotification: true,
  });
};

const applyCommand = (command: TimerCoordinatorCommand) => {
  const now = Date.now();

  if (command.type === "restore-active-timer") {
    applyActiveTimerSnapshot(command.snapshot);
    return;
  }

  if (command.type === "report-idle-reminder-time") {
    applyIdleReminderReport(command);
    return;
  }
  if (command.type === "attempt-idle-reminder-notification") {
    applyIdleReminderNotificationAttempt(command.intervalId, command.tabId);
    return;
  }

  const transitionId =
    "transitionId" in command && command.transitionId
      ? command.transitionId
      : command.type === "resolve-reflection"
        ? createStableTimerTransitionId(
            `session:${command.sessionId}:reflection-resolved`,
          )
        : crypto.randomUUID();

  if (command.type === "save-distraction-logs") {
    useSessionHistoryStore
      .getState()
      .saveDistractionLogs(command.intervalId, command.reasons);
    return;
  }

  if (command.type === "edit-distraction-log") {
    useSessionHistoryStore
      .getState()
      .editDistractionLog(command.logId, command.changes);
    return;
  }

  if (command.type === "remove-distraction-log") {
    useSessionHistoryStore.getState().removeDistractionLog(command.logId);
    return;
  }

  if (command.type === "dismiss-idle-reminder") {
    useSessionHistoryStore.getState().dismissIdleReminder(command.intervalId);
    return;
  }

  if (command.type === "start-focus-from-idle") {
    const history = useSessionHistoryStore.getState();
    const session = useSessionStore.getState();
    const timer = useCountdownTimerStore.getState();
    if (history.lastCompletedSession) {
      throw new Error("Finish the session reflection before starting Focus.");
    }

    if (session.timerMode === "stopwatch") {
      session.setCurrentSessionType("Focus");
      timer.setStopwatchState({
        ...createIdleStopwatchState(),
        status: "running",
        segmentStartedAt: new Date(now).toISOString(),
      });
      history.closeIdleInterval(now);
      updateLocalActiveTimerSnapshot(now, transitionId);
      return;
    }

    if (
      session.currentSessionType !== "Focus" ||
      timer.remainingTimeInSeconds <= 0
    ) {
      session.setCurrentSessionType("Focus");
      resetTimerForSession("Focus", now, false, transitionId);
    }
    applyCommand({ type: "start", transitionId });
    return;
  }

  if (command.type === "set-overrun-attribution") {
    useSessionStore.getState().setAttributeSessionOverrun(command.enabled);
    return;
  }

  if (command.type === "set-session-count-limit") {
    if (isValidSessionCountLimit(command.limit)) {
      useSessionStore.getState().setSessionCountLimit(command.limit);
    }
    return;
  }

  if (command.type === "set-idle-reminder-delay") {
    if (isValidIdleReminderDelay(command.delay)) {
      useSessionStore.getState().setIdleReminderDelay(command.delay);
    }
    return;
  }

  if (command.type === "set-timer-mode") {
    if (
      command.mode === "pomodoro" ||
      command.mode === "adaptive" ||
      command.mode === "stopwatch"
    ) {
      setTimerMode(command.mode, now, transitionId);
    }
    return;
  }

  if (command.type === "set-adaptive-break-ratio") {
    if (isValidAdaptiveBreakRatio(command.ratio)) {
      useSessionStore.getState().setAdaptiveBreakRatio(command.ratio);
    }
    return;
  }

  if (command.type === "reflection-draft") {
    useSessionHistoryStore.getState().setReflectionDraft(command.draft);
    return;
  }

  if (command.type === "resolve-reflection") {
    const history = useSessionHistoryStore.getState();
    if (history.lastCompletedSession?.id !== command.sessionId) return;
    const session = useSessionStore.getState();
    const timer = useCountdownTimerStore.getState();
    let shouldAdvanceAdaptive = false;
    // A pending Focus reflection only needs the adaptive advance when the
    // session is still on Focus. The end-focus command already advanced to
    // the computed Short Break, so advancing again would flip back to Focus.
    if (
      session.timerMode === "adaptive" &&
      history.lastCompletedSession?.sessionType === "Focus" &&
      session.currentSessionType === "Focus"
    ) {
      const overrunInterval = history.trackedIntervals.find(
        (interval) =>
          interval.kind === "overrun" &&
          interval.sessionId === command.sessionId &&
          interval.endedAt === null,
      );
      const overrunElapsed = overrunInterval
        ? getTrackedIntervalElapsedSeconds(overrunInterval)
        : 0;
      const actualFocus =
        convertMinutesToSeconds(session.focusDuration) + overrunElapsed;
      const breakSeconds = computeAdaptiveBreak(
        actualFocus,
        session.adaptiveBreakRatio,
      );
      // The override is stored in minutes to match the duration contract
      timer.setAdaptiveBreakOverride(breakSeconds / 60);
      shouldAdvanceAdaptive = true;
    }
    if (command.save)
      saveReflection(
        command.sessionId,
        command.draft,
        command.mood,
        command.imageUrls,
        command.emoji,
      );
    history.resolvePendingSession(command.sessionId, now, transitionId);
    if (shouldAdvanceAdaptive) {
      advanceSession(now, false, transitionId);
    }
    updateLocalActiveTimerSnapshot(now, transitionId);
    return;
  }

  const timer = useCountdownTimerStore.getState();
  const history = useSessionHistoryStore.getState();
  const session = useSessionStore.getState();

  if (command.type === "timer-ended") {
    if (
      session.timerMode === "stopwatch" ||
      timer.timerRunId !== command.timerRunId
    ) {
      return;
    }
    const currentSessionType = session.currentSessionType;
    history.completeSession(
      currentSessionType,
      timer.activeRunDurationInSeconds ??
        convertMinutesToSeconds(timer.startTimeInMinutes),
      command.endTime,
      command.timerRunId,
      session.attributeSessionOverrun,
      command.transitionId,
    );
    session.setPreviousSessionType(currentSessionType);
    const isAdaptiveFocusEnd =
      session.timerMode === "adaptive" && currentSessionType === "Focus";
    if (!isAdaptiveFocusEnd) {
      advanceSession(now, false, command.transitionId);
    }
    updateLocalActiveTimerSnapshot(now, command.transitionId);
    return;
  }

  if (
    command.type === "stopwatch-start" ||
    command.type === "stopwatch-pause" ||
    command.type === "stopwatch-resume" ||
    command.type === "stopwatch-stop" ||
    command.type === "stopwatch-reset"
  ) {
    if (session.timerMode !== "stopwatch") return;

    const stopwatchState = timer.stopwatchState;
    if (command.type === "stopwatch-start") {
      if (stopwatchState.status !== "idle") return;
      history.closeTrackedIntervals(now);
      timer.setStopwatchState({
        ...stopwatchState,
        status: "running",
        segmentStartedAt: new Date(now).toISOString(),
        resumeOnModeReturn: false,
      });
    } else if (command.type === "stopwatch-pause") {
      if (stopwatchState.status !== "running") return;
      timer.setStopwatchState({
        ...stopwatchState,
        status: "paused",
        elapsedMilliseconds: getStopwatchElapsedMilliseconds(
          stopwatchState,
          now,
        ),
        segmentStartedAt: null,
        resumeOnModeReturn: false,
      });
    } else if (command.type === "stopwatch-resume") {
      if (stopwatchState.status !== "paused") return;
      timer.setStopwatchState({
        ...stopwatchState,
        status: "running",
        segmentStartedAt: new Date(now).toISOString(),
        resumeOnModeReturn: false,
      });
    } else if (command.type === "stopwatch-stop") {
      if (
        stopwatchState.status !== "running" &&
        stopwatchState.status !== "paused"
      ) {
        return;
      }
      timer.setStopwatchState({
        ...stopwatchState,
        status: "stopped",
        elapsedMilliseconds: getStopwatchElapsedMilliseconds(
          stopwatchState,
          now,
        ),
        segmentStartedAt: null,
        resumeOnModeReturn: false,
      });
      history.startIdleInterval(now, transitionId);
    } else {
      timer.setStopwatchState({
        ...createIdleStopwatchState(),
        resumeCountdownOnReturn: stopwatchState.resumeCountdownOnReturn,
      });
    }

    updateLocalActiveTimerSnapshot(now, transitionId);
    return;
  }

  if (history.lastCompletedSession) return;

  if (command.type === "start") {
    if (!timer.timerPaused || timer.remainingTimeInSeconds <= 0) return;
    history.closeIdleInterval(now);
    const runId = timer.timerRunId ?? crypto.randomUUID();
    const activeDuration =
      timer.activeRunDurationInSeconds ??
      (timer.timerRunId
        ? timer.remainingTimeInSeconds
        : convertMinutesToSeconds(timer.startTimeInMinutes));
    timer.setTimerRun(runId, activeDuration);
    timer.setTimerPaused(false);
    timer.setTimerRunning(true);
    const endTime = now + timer.remainingTimeInSeconds * 1_000;
    saveToLocalStorage("timerEndTime", endTime);
    saveToLocalStorage("timerPausedRemainingTime", null);
    updateLocalActiveTimerSnapshot(now, transitionId);
    return;
  }

  if (command.type === "pause") {
    if (timer.timerPaused || !timer.timerRunning) return;
    timer.setTimerPaused(true);
    saveToLocalStorage(
      "timerPausedRemainingTime",
      timer.remainingTimeInSeconds,
    );
    saveToLocalStorage("timerEndTime", null);
    history.startIdleInterval(now, transitionId);
    updateLocalActiveTimerSnapshot(now, transitionId);
    return;
  }

  if (command.type === "reset") {
    resetTimerForSession(session.currentSessionType, now, true, transitionId);
    updateLocalActiveTimerSnapshot(now, transitionId);
    return;
  }

  if (command.type === "skip") {
    advanceSession(now, true, transitionId);
    updateLocalActiveTimerSnapshot(now, transitionId);
    return;
  }

  if (command.type === "switch-session") {
    if (command.sessionType === session.currentSessionType) return;
    session.setCurrentSessionType(command.sessionType);
    resetTimerForSession(command.sessionType, now, true, transitionId);
    updateLocalActiveTimerSnapshot(now, transitionId);
  }

  if (command.type === "end-focus") {
    if (session.currentSessionType !== "Focus") return;
    const actualFocus = timer.sessionProgressInSeconds;
    const runId = timer.timerRunId ?? crypto.randomUUID();
    const completionTransitionId =
      command.transitionId ??
      createStableTimerTransitionId(`run:${runId}:completion`);
    history.completeSession(
      "Focus",
      actualFocus,
      now,
      runId,
      session.attributeSessionOverrun,
      completionTransitionId,
    );
    session.setPreviousSessionType("Focus");
    const breakSeconds = computeAdaptiveBreak(
      actualFocus,
      session.adaptiveBreakRatio,
    );
    // The override is stored in minutes to match the duration contract
    timer.setAdaptiveBreakOverride(breakSeconds / 60);
    advanceSession(now, true, completionTransitionId);
    updateLocalActiveTimerSnapshot(now, completionTransitionId);
    return;
  }
};

const enqueueCommand = (
  command: TimerCoordinatorCommand,
  requestId?: string,
) => {
  const coordinator = activeCoordinator;
  if (!coordinator) return Promise.resolve();
  const shouldBroadcastTimerState =
    command.type !== "report-idle-reminder-time" &&
    command.type !== "attempt-idle-reminder-notification";
  const operation = coordinator.commandQueue
    .then(() => applyCommand(command))
    .then(() => {
      if (shouldBroadcastTimerState) broadcastTimerState();
      if (requestId) {
        coordinator.channel?.postMessage({
          type: "command-result",
          requestId,
        } satisfies TimerCoordinatorMessage);
      }
    });
  coordinator.commandQueue = operation.catch((error: unknown) => {
    if (requestId) {
      coordinator.channel?.postMessage({
        type: "command-result",
        requestId,
        error: error instanceof Error ? error.message : "Timer restore failed.",
      } satisfies TimerCoordinatorMessage);
    }
  });

  return operation;
};

const recoverCoordinatorState = () => {
  const timer = useCountdownTimerStore.getState();
  const history = useSessionHistoryStore.getState();
  const session = useSessionStore.getState();
  const now = Date.now();
  const endTime = getFromLocalStorage<number>("timerEndTime");

  if (session.timerMode === "stopwatch") {
    const snapshot = timer.activeTimerSnapshot;
    if (snapshot) applyActiveTimerSnapshot(snapshot);

    const currentTimer = useCountdownTimerStore.getState();
    const countdownWasRunning = snapshot
      ? snapshot.status === "running"
      : endTime !== null && !currentTimer.timerPaused;
    if (countdownWasRunning) {
      const countdownEndTime = snapshot?.endsAt
        ? Date.parse(snapshot.endsAt)
        : endTime;
      const remainingTime = Math.max(
        0,
        Math.round(((countdownEndTime ?? now) - now) / 1_000),
      );
      const runId = currentTimer.timerRunId ?? crypto.randomUUID();
      const duration =
        currentTimer.activeRunDurationInSeconds ??
        convertMinutesToSeconds(currentTimer.startTimeInMinutes);
      if (
        !currentTimer.timerRunId ||
        currentTimer.activeRunDurationInSeconds === null
      ) {
        currentTimer.setTimerRun(runId, duration);
      }
      currentTimer.setRemainingTimeInSeconds(remainingTime);
      currentTimer.setTimerPaused(true);
      currentTimer.setStopwatchState({
        ...currentTimer.stopwatchState,
        resumeCountdownOnReturn: true,
      });
      saveToLocalStorage("timerEndTime", null);
      saveToLocalStorage("timerPausedRemainingTime", remainingTime);
    } else if (!snapshot) {
      const pausedRemaining = getFromLocalStorage<number>(
        "timerPausedRemainingTime",
      );
      if (pausedRemaining !== null) {
        currentTimer.setRemainingTimeInSeconds(pausedRemaining);
        const runId = currentTimer.timerRunId ?? crypto.randomUUID();
        const duration =
          currentTimer.activeRunDurationInSeconds ??
          convertMinutesToSeconds(currentTimer.startTimeInMinutes);
        if (
          !currentTimer.timerRunId ||
          currentTimer.activeRunDurationInSeconds === null
        ) {
          currentTimer.setTimerRun(runId, duration);
        }
      }
    }

    const recoveredTimer = useCountdownTimerStore.getState();
    if (recoveredTimer.stopwatchState.status === "stopped") {
      history.startIdleInterval(now);
    } else {
      history.closeTrackedIntervals(now);
    }
    updateLocalActiveTimerSnapshot(now);
    return;
  }

  if (timer.activeTimerSnapshot) {
    const snapshot = timer.activeTimerSnapshot;
    applyActiveTimerSnapshot(snapshot);
    const isRunning = snapshot.status === "running";
    history.initializeTracking(
      isRunning && snapshot.endsAt
        ? Date.parse(snapshot.endsAt) -
            (snapshot.activeRunDurationSeconds ?? 0) * 1_000
        : now,
      isRunning,
      session.attributeSessionOverrun,
      snapshot.transitionId,
    );
    return;
  }

  let recoveryTransitionId: string = crypto.randomUUID();

  if (endTime !== null) {
    const runId = timer.timerRunId ?? crypto.randomUUID();
    const duration =
      timer.activeRunDurationInSeconds ??
      convertMinutesToSeconds(timer.startTimeInMinutes);
    recoveryTransitionId = createStableTimerTransitionId(
      endTime <= now ? `run:${runId}:completion` : `run:${runId}:recovered`,
    );
    if (!timer.timerRunId || timer.activeRunDurationInSeconds === null) {
      timer.setTimerRun(runId, duration);
    }

    if (endTime <= now) {
      const completedSession = history.sessions.find(
        (item) => item.id === runId,
      );
      // Adaptive Focus sessions get the same proportional break the live
      // timer end path computes, so recovery lands on the Short Break.
      const isAdaptiveFocusEnd =
        session.timerMode === "adaptive" &&
        session.currentSessionType === "Focus" &&
        (completedSession?.sessionType ?? session.currentSessionType) ===
          "Focus";
      const settleExpiredFocus = () => {
        if (!isAdaptiveFocusEnd) {
          advanceSession(now, false, recoveryTransitionId);
          return;
        }
        const overrunInterval = useSessionHistoryStore
          .getState()
          .trackedIntervals.find(
            (interval) =>
              interval.kind === "overrun" &&
              interval.sessionId === runId &&
              interval.endedAt === null,
          );
        const overrunElapsed = overrunInterval
          ? getTrackedIntervalElapsedSeconds(overrunInterval)
          : 0;
        const actualFocus =
          (completedSession?.durationInSeconds ?? duration) + overrunElapsed;
        const breakSeconds = computeAdaptiveBreak(
          actualFocus,
          session.adaptiveBreakRatio,
        );
        // The override is stored in minutes to match the duration contract
        timer.setAdaptiveBreakOverride(breakSeconds / 60);
        advanceSession(now, false, recoveryTransitionId);
      };

      history.completeSession(
        completedSession?.sessionType ?? session.currentSessionType,
        completedSession?.durationInSeconds ?? duration,
        endTime,
        runId,
        session.attributeSessionOverrun,
        recoveryTransitionId,
      );

      if (!completedSession) {
        session.setPreviousSessionType(session.currentSessionType);
        settleExpiredFocus();
      } else if (
        history.lastCompletedSession?.id === runId &&
        session.currentSessionType === completedSession.sessionType
      ) {
        session.setPreviousSessionType(completedSession.sessionType);
        settleExpiredFocus();
      } else {
        resetTimerForSession(
          session.currentSessionType,
          now,
          false,
          recoveryTransitionId,
        );
      }
    } else {
      timer.setTimerRunning(true);
      timer.setTimerPaused(false);
      timer.setRemainingTimeInSeconds(
        Math.max(0, Math.round((endTime - now) / 1_000)),
      );
    }
  } else {
    const pausedRemaining = getFromLocalStorage<number>(
      "timerPausedRemainingTime",
    );
    if (pausedRemaining !== null) {
      timer.setRemainingTimeInSeconds(pausedRemaining);
      const runId = timer.timerRunId ?? crypto.randomUUID();
      const duration =
        timer.activeRunDurationInSeconds ??
        convertMinutesToSeconds(timer.startTimeInMinutes);
      if (!timer.timerRunId || timer.activeRunDurationInSeconds === null) {
        timer.setTimerRun(runId, duration);
      }
      recoveryTransitionId = createStableTimerTransitionId(
        `run:${runId}:paused-recovery`,
      );
    }
  }

  const timerIsActive = endTime !== null && endTime > now;
  history.initializeTracking(
    timerIsActive
      ? endTime! - (timer.activeRunDurationInSeconds ?? 0) * 1_000
      : now,
    timerIsActive,
    session.attributeSessionOverrun,
    recoveryTransitionId,
  );

  const recoveredTimer = useCountdownTimerStore.getState();
  const recoveredSession = useSessionStore.getState();
  const pausedRemaining = getFromLocalStorage<number>(
    "timerPausedRemainingTime",
  );
  const hasLocalTimerState =
    endTime !== null ||
    pausedRemaining !== null ||
    recoveredTimer.timerRunId !== null ||
    recoveredTimer.sessionProgressInSeconds > 0 ||
    recoveredTimer.adaptiveBreakOverride !== null ||
    recoveredSession.currentSessionType !== "Focus" ||
    recoveredSession.currentSessionCount > 0;

  if (hasLocalTimerState) {
    updateLocalActiveTimerSnapshot(now, recoveryTransitionId);
  }
};

const applyRemoteSnapshot = async (snapshot: TimerSnapshot) => {
  await Promise.all([
    useCountdownTimerStore.persist.rehydrate(),
    useSessionHistoryStore.persist.rehydrate(),
    useSessionStore.persist.rehydrate(),
    useJournalStore.persist.rehydrate(),
  ]);
  useCountdownTimerStore.setState({
    timerRunning: snapshot.timerRunning,
    timerPaused: snapshot.timerPaused,
    remainingTimeInSeconds: snapshot.remainingTimeInSeconds,
    sessionProgressInSeconds: snapshot.sessionProgressInSeconds,
    adaptiveBreakOverride: snapshot.adaptiveBreakOverride ?? null,
    activeTimerSnapshot: snapshot.activeTimerSnapshot,
    stopwatchState: snapshot.stopwatchState ?? createIdleStopwatchState(),
  });
  useSessionStore.setState({
    currentSessionType: snapshot.currentSessionType,
    currentSessionCount: snapshot.currentSessionCount,
  });
  saveToLocalStorage("timerEndTime", snapshot.timerEndTime);
  saveToLocalStorage(
    "timerPausedRemainingTime",
    snapshot.timerPausedRemainingTime,
  );
  updateStatus({ ready: true, supported: true, isCoordinator: false });
  markRestoreStateApplied(snapshot.activeTimerSnapshot?.transitionId);
};

const waitForCoordinatorReady = (
  coordinator: NonNullable<typeof activeCoordinator>,
) =>
  new Promise<void>((resolve, reject) => {
    if (coordinatorStatus.ready) {
      resolve();
      return;
    }

    const unsubscribe = subscribeToTimerCoordinator(() => {
      if (coordinator.disposed || activeCoordinator !== coordinator) {
        clearTimeout(timeout);
        unsubscribe();
        reject(new Error("Timer coordinator stopped before restore."));
      } else if (coordinatorStatus.ready) {
        clearTimeout(timeout);
        unsubscribe();
        resolve();
      }
    });
    const timeout = setTimeout(() => {
      unsubscribe();
      reject(new Error("Timed out waiting for the timer coordinator."));
    }, RESTORE_TIMEOUT_MS);
  });

const initializeCoordinator = () => {
  const coordinator = activeCoordinator;
  if (!coordinator) return;
  coordinator.isOwner = true;
  recoverCoordinatorState();
  if (coordinator.disposed) return;
  updateStatus({ ready: true, supported: true, isCoordinator: true });
  broadcastTimerState();
  coordinator.queuedCommands.forEach(({ command, requestId }) => {
    void enqueueCommand(command, requestId).catch(() => undefined);
  });
  coordinator.queuedCommands = [];
};

export const startTimerCoordinator = () => {
  if (activeCoordinator) return () => undefined;

  const supported =
    typeof window !== "undefined" &&
    typeof BroadcastChannel !== "undefined" &&
    "locks" in navigator;
  const coordinator = {
    channel: supported ? new BroadcastChannel(CHANNEL_NAME) : null,
    disposed: false,
    isOwner: false,
    releaseLock: null as (() => void) | null,
    queuedCommands: [] as QueuedCommand[],
    commandQueue: Promise.resolve(),
  };
  activeCoordinator = coordinator;

  if (!supported) {
    recoverCoordinatorState();
    updateStatus({ ready: true, supported: false, isCoordinator: true });
    return () => stopTimerCoordinator(coordinator);
  }

  updateStatus({ ready: false, supported: true, isCoordinator: false });
  coordinator.channel!.onmessage = (
    event: MessageEvent<TimerCoordinatorMessage>,
  ) => {
    const message = event.data;
    if (message.type === "command") {
      if (coordinator.isOwner) {
        if (coordinatorStatus.ready) {
          void enqueueCommand(message.command, message.requestId).catch(
            () => undefined,
          );
        } else {
          coordinator.queuedCommands.push({
            command: message.command,
            requestId: message.requestId,
          });
        }
      }
      return;
    }

    if (message.type === "idle-reminder") {
      if (!coordinator.isOwner) {
        idleReminderListeners.forEach((listener) => listener(message.event));
      }
      return;
    }

    if (message.type === "command-result") {
      if (pendingCommandResults.has(message.requestId)) {
        settlePendingCommandResult(
          message.requestId,
          message.error ? new Error(message.error) : undefined,
        );
        return;
      }
      const pending = pendingRestores.get(message.requestId);
      if (!pending) return;
      if (message.error) {
        rejectPendingRestore(message.requestId, new Error(message.error));
      } else {
        pending.commandCompleted = true;
        completePendingRestore(message.requestId);
      }
      return;
    }

    if (message.type === "request-state") {
      if (coordinator.isOwner && coordinatorStatus.ready) broadcastTimerState();
      return;
    }

    if (!coordinator.isOwner) {
      void applyRemoteSnapshot(message.snapshot).catch((error: unknown) => {
        rejectPendingRestoresForTransition(
          message.snapshot.activeTimerSnapshot?.transitionId,
          error instanceof Error
            ? error
            : new Error("Timer state restore failed."),
        );
      });
    }
  };
  coordinator.channel!.postMessage({
    type: "request-state",
  } satisfies TimerCoordinatorMessage);

  void navigator.locks
    .request(LOCK_NAME, async () => {
      if (coordinator.disposed) return;
      coordinator.isOwner = true;
      await Promise.all([
        useCountdownTimerStore.persist.rehydrate(),
        useSessionHistoryStore.persist.rehydrate(),
        useSessionStore.persist.rehydrate(),
        useJournalStore.persist.rehydrate(),
      ]);
      initializeCoordinator();
      await new Promise<void>((resolve) => {
        coordinator.releaseLock = resolve;
      });
      coordinator.isOwner = false;
      if (!coordinator.disposed)
        updateStatus({ ready: false, supported: true, isCoordinator: false });
    })
    .catch(() => {
      if (coordinator.disposed) return;
      coordinator.channel?.close();
      coordinator.channel = null;
      coordinator.isOwner = true;
      recoverCoordinatorState();
      updateStatus({ ready: true, supported: false, isCoordinator: true });
    });

  return () => stopTimerCoordinator(coordinator);
};

const stopTimerCoordinator = (
  coordinator: NonNullable<typeof activeCoordinator>,
) => {
  if (coordinator.disposed) return;
  coordinator.disposed = true;
  coordinator.releaseLock?.();
  coordinator.channel?.close();
  pendingRestores.forEach((_pending, requestId) => {
    rejectPendingRestore(
      requestId,
      new Error("Timer coordinator stopped before restore completed."),
    );
  });
  pendingCommandResults.forEach((_pending, requestId) => {
    settlePendingCommandResult(
      requestId,
      new Error("Timer coordinator stopped before the command completed."),
    );
  });
  if (activeCoordinator === coordinator) activeCoordinator = null;
  updateStatus({ ready: false, supported: true, isCoordinator: false });
};

export const dispatchTimerCommand = (command: TimerCoordinatorCommand) => {
  const coordinator = activeCoordinator;
  if (coordinator?.channel && coordinatorStatus.supported) {
    if (coordinator.isOwner && coordinatorStatus.ready) {
      void enqueueCommand(command).catch(() => undefined);
    } else {
      coordinator.channel.postMessage({
        type: "command",
        command,
      } satisfies TimerCoordinatorMessage);
    }
    return;
  }

  applyCommand(command);
};

export const dispatchTimerCommandWithResult = async (
  command: TimerCoordinatorCommand,
): Promise<void> => {
  const coordinator = activeCoordinator;
  if (!coordinator?.channel || !coordinatorStatus.supported) {
    applyCommand(command);
    return;
  }

  if (!coordinatorStatus.ready) await waitForCoordinatorReady(coordinator);
  if (activeCoordinator !== coordinator || coordinator.disposed) {
    throw new Error("Timer coordinator stopped before the command completed.");
  }
  if (coordinator.isOwner) {
    await enqueueCommand(command);
    return;
  }

  const requestId = crypto.randomUUID();
  await new Promise<void>((resolve, reject) => {
    const timeout = setTimeout(() => {
      settlePendingCommandResult(
        requestId,
        new Error("Timed out waiting for the timer command."),
      );
    }, RESTORE_TIMEOUT_MS);
    pendingCommandResults.set(requestId, { resolve, reject, timeout });
    coordinator.channel!.postMessage({
      type: "command",
      command,
      requestId,
    } satisfies TimerCoordinatorMessage);
  });
};

export const restoreActiveTimerSnapshot = async (
  snapshot: ActiveTimerSnapshot,
): Promise<void> => {
  const command: TimerCoordinatorCommand = {
    type: "restore-active-timer",
    snapshot,
  };
  const coordinator = activeCoordinator;

  if (!coordinator) {
    await Promise.all([
      useCountdownTimerStore.persist.rehydrate(),
      useSessionStore.persist.rehydrate(),
    ]);
    applyActiveTimerSnapshot(snapshot);
    return;
  }

  if (!coordinatorStatus.ready) await waitForCoordinatorReady(coordinator);
  if (activeCoordinator !== coordinator || coordinator.disposed) {
    throw new Error("Timer coordinator stopped before restore completed.");
  }

  if (coordinator.isOwner || !coordinator.channel) {
    await enqueueCommand(command);
    return;
  }

  const requestId = crypto.randomUUID();
  await new Promise<void>((resolve, reject) => {
    const timeout = setTimeout(() => {
      rejectPendingRestore(
        requestId,
        new Error("Timed out waiting for the timer snapshot to restore."),
      );
    }, RESTORE_TIMEOUT_MS);
    pendingRestores.set(requestId, {
      transitionId: snapshot.transitionId,
      commandCompleted: false,
      stateApplied: false,
      resolve,
      reject,
      timeout,
    });
    coordinator.channel!.postMessage({
      type: "command",
      command,
      requestId,
    } satisfies TimerCoordinatorMessage);
  });
};

export const isTimerCoordinatorOwner = () =>
  !activeCoordinator ||
  !coordinatorStatus.supported ||
  coordinatorStatus.isCoordinator;

export const broadcastReflectionDraft = (draft: string) =>
  dispatchTimerCommand({ type: "reflection-draft", draft });

export const requestReflectionResolution = (
  sessionId: string,
  draft: string,
  save: boolean,
  mood: string | null = null,
  imageUrls: string[] = [],
  emoji: string | null = null,
) =>
  dispatchTimerCommand({
    type: "resolve-reflection",
    sessionId,
    draft,
    save,
    mood,
    imageUrls,
    emoji,
  });
