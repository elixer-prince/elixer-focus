import type { CompletedSession } from "@/features/countdown-timer/types/completed-session";
import type { CountdownSession } from "@/features/countdown-timer/types/session";
import type { TrackedInterval } from "@/features/countdown-timer/types/tracked-interval";
import type {
  DistractionLog,
  DistractionLogChanges,
  DistractionReasonInput,
} from "@/features/countdown-timer/types/distraction-log";
import {
  isDistractionReasonCode,
  normalizeDistractionNote,
} from "@/features/countdown-timer/utils/distraction-logs";
import {
  closeOpenTrackedIntervals,
  openTrackedInterval,
} from "@/features/countdown-timer/utils/tracked-intervals";
import {
  createStableTimerTransitionId,
  createTrackedIntervalId,
} from "@/features/countdown-timer/utils/timer-identities";
import {
  useCurrentSessionType,
  useSessionStore,
} from "@/features/countdown-timer/stores/session-store";
import {
  useCountdownTimerStore,
  useSessionProgressInSeconds,
  useTimerPaused,
  useTimerRunning,
} from "@/features/countdown-timer/stores/countdown-store";
import { createPersistOptions, persist } from "@/stores/persist-config";
import { create } from "zustand";
import { immer } from "zustand/middleware/immer";

type SessionHistoryState = {
  sessions: CompletedSession[];
  lastCompletedSession: CompletedSession | null;
  trackedIntervals: TrackedInterval[];
  reflectionDraft: string;
  idleReminderProgress: Record<string, IdleReminderProgress>;
  distractionLogs: DistractionLog[];
};

export type IdleReminderProgress = {
  accumulatedAwakeMilliseconds: number;
  accountedThrough: number;
  reminded: boolean;
  acknowledged: boolean;
  notificationAttempted: boolean;
};

type SessionHistoryActions = {
  addSession: (
    sessionType: CountdownSession,
    durationInSeconds: number,
  ) => void;
  completeSession: (
    sessionType: CountdownSession,
    durationInSeconds: number,
    completedAt: number,
    id: string,
    attributeOverrun: boolean,
    transitionId?: string,
  ) => void;
  initializeTracking: (
    at: number,
    timerActive: boolean,
    attributeOverrun: boolean,
    transitionId?: string,
  ) => void;
  startIdleInterval: (at: number, transitionId?: string) => void;
  closeIdleInterval: (at: number) => void;
  closeTrackedIntervals: (at: number) => void;
  resolvePendingSession: (
    id: string,
    at: number,
    transitionId?: string,
  ) => void;
  setReflectionDraft: (draft: string) => void;
  setIdleReminderProgress: (
    intervalId: string,
    progress: IdleReminderProgress,
  ) => void;
  clearIdleReminderProgress: (intervalId: string) => void;
  saveDistractionLogs: (
    intervalId: string,
    reasons: DistractionReasonInput[],
  ) => DistractionLog[];
  editDistractionLog: (
    logId: string,
    changes: DistractionLogChanges,
  ) => DistractionLog;
  removeDistractionLog: (logId: string) => void;
  dismissIdleReminder: (intervalId: string) => void;
  removeSession: (id: string) => void;
  clearLastCompletedSession: () => void;
};

export type SessionHistoryStore = SessionHistoryState & SessionHistoryActions;

const clearOpenIdleReminderProgress = (state: SessionHistoryState) => {
  state.trackedIntervals.forEach((interval) => {
    if (interval.kind === "idle" && interval.endedAt === null) {
      delete state.idleReminderProgress[interval.id];
    }
  });
};

const createIdleReminderProgress = (at: number): IdleReminderProgress => ({
  accumulatedAwakeMilliseconds: 0,
  accountedThrough: at,
  reminded: false,
  acknowledged: false,
  notificationAttempted: false,
});

const initializeOpenIdleReminderProgress = (state: SessionHistoryState) => {
  const openIdleInterval = state.trackedIntervals.find(
    (interval) => interval.kind === "idle" && interval.endedAt === null,
  );
  if (openIdleInterval) {
    state.idleReminderProgress[openIdleInterval.id] ??=
      createIdleReminderProgress(openIdleInterval.startedAt);
  }
};

export const useSessionHistoryStore = create<SessionHistoryStore>()(
  persist(
    immer((set, get) => ({
      sessions: [],
      lastCompletedSession: null,
      trackedIntervals: [],
      reflectionDraft: "",
      idleReminderProgress: {},
      distractionLogs: [],

      addSession: (sessionType, durationInSeconds) =>
        get().completeSession(
          sessionType,
          durationInSeconds,
          Date.now(),
          crypto.randomUUID(),
          useSessionStore.getState().attributeSessionOverrun,
        ),

      completeSession: (
        sessionType,
        durationInSeconds,
        completedAt,
        id,
        attributeOverrun,
        transitionId,
      ) =>
        set((state) => {
          const existingSession = state.sessions.find(
            (session) => session.id === id,
          );
          if (!existingSession) {
            const newSession: CompletedSession = {
              id,
              sessionType,
              durationInSeconds,
              completedAt,
              createdAt: completedAt,
              updatedAt: completedAt,
            };
            state.sessions.push(newSession);
            state.lastCompletedSession = newSession;
            state.reflectionDraft = "";
          }

          const kind = attributeOverrun ? "overrun" : "idle";
          const stableTransitionId =
            transitionId ??
            createStableTimerTransitionId(`run:${id}:completion`);
          const intervalId = createTrackedIntervalId(stableTransitionId, kind);
          if (
            state.trackedIntervals.some(
              (interval) => interval.id === intervalId,
            )
          ) {
            return;
          }

          clearOpenIdleReminderProgress(state);
          const intervals = closeOpenTrackedIntervals(
            state.trackedIntervals,
            completedAt,
          );
          state.trackedIntervals = openTrackedInterval(
            intervals,
            kind,
            completedAt,
            attributeOverrun ? id : null,
            intervalId,
          );
          initializeOpenIdleReminderProgress(state);
        }),

      initializeTracking: (at, timerActive, attributeOverrun, transitionId) =>
        set((state) => {
          const openIntervals = state.trackedIntervals.filter(
            (interval) => interval.endedAt === null,
          );
          if (timerActive && !state.lastCompletedSession) {
            if (openIntervals.length > 0) {
              clearOpenIdleReminderProgress(state);
              state.trackedIntervals = closeOpenTrackedIntervals(
                state.trackedIntervals,
                at,
              );
            }
            return;
          }

          const session = state.lastCompletedSession;
          const kind = session && attributeOverrun ? "overrun" : "idle";
          const sessionId = kind === "overrun" ? (session?.id ?? null) : null;
          if (
            openIntervals.length === 1 &&
            openIntervals[0]?.kind === kind &&
            openIntervals[0]?.sessionId === sessionId
          ) {
            return;
          }
          if (openIntervals.length > 0) {
            clearOpenIdleReminderProgress(state);
            state.trackedIntervals = closeOpenTrackedIntervals(
              state.trackedIntervals,
              at,
            );
          }

          const startedAt = session?.completedAt ?? at;
          const identity =
            transitionId ??
            createStableTimerTransitionId(
              session ? `session:${session.id}:tracking` : `idle:${at}`,
            );
          state.trackedIntervals = openTrackedInterval(
            state.trackedIntervals,
            kind,
            startedAt,
            sessionId,
            createTrackedIntervalId(identity, kind),
          );
          initializeOpenIdleReminderProgress(state);
        }),

      startIdleInterval: (at, transitionId) =>
        set((state) => {
          if (state.lastCompletedSession) return;
          const identity =
            transitionId ?? createStableTimerTransitionId(`idle:${at}`);
          state.trackedIntervals = openTrackedInterval(
            state.trackedIntervals,
            "idle",
            at,
            null,
            createTrackedIntervalId(identity, "idle"),
          );
          initializeOpenIdleReminderProgress(state);
        }),

      closeIdleInterval: (at) =>
        set((state) => {
          const openInterval = state.trackedIntervals.find(
            (interval) => interval.endedAt === null,
          );
          if (openInterval?.kind === "idle") {
            delete state.idleReminderProgress[openInterval.id];
            state.trackedIntervals = closeOpenTrackedIntervals(
              state.trackedIntervals,
              at,
            );
          }
        }),

      closeTrackedIntervals: (at) =>
        set((state) => {
          if (
            !state.trackedIntervals.some(
              (interval) => interval.endedAt === null,
            )
          ) {
            return;
          }
          clearOpenIdleReminderProgress(state);
          state.trackedIntervals = closeOpenTrackedIntervals(
            state.trackedIntervals,
            at,
          );
        }),

      resolvePendingSession: (id, at, transitionId) =>
        set((state) => {
          if (state.lastCompletedSession?.id !== id) return;

          const openOverrun = state.trackedIntervals.find(
            (interval) =>
              interval.kind === "overrun" &&
              interval.sessionId === id &&
              interval.endedAt === null,
          );
          if (openOverrun) {
            const identity =
              transitionId ??
              createStableTimerTransitionId(
                `session:${id}:reflection-resolved`,
              );
            state.trackedIntervals = openTrackedInterval(
              closeOpenTrackedIntervals(state.trackedIntervals, at),
              "idle",
              at,
              null,
              createTrackedIntervalId(identity, "idle"),
            );
            initializeOpenIdleReminderProgress(state);
          }
          state.lastCompletedSession = null;
          state.reflectionDraft = "";
        }),

      setReflectionDraft: (draft) =>
        set((state) => {
          if (state.lastCompletedSession) state.reflectionDraft = draft;
        }),

      setIdleReminderProgress: (intervalId, progress) =>
        (() => {
          const previousState = get();
          try {
            set((state) => {
              state.idleReminderProgress[intervalId] = progress;
            });
          } catch (error) {
            try {
              set(previousState, true);
            } catch {
              // Preserve the original storage error for the caller.
            }
            throw error;
          }
        })(),

      clearIdleReminderProgress: (intervalId) =>
        set((state) => {
          delete state.idleReminderProgress[intervalId];
        }),

      saveDistractionLogs: (intervalId, reasons) => {
        const current = get();
        const interval = current.trackedIntervals.find(
          (trackedInterval) => trackedInterval.id === intervalId,
        );
        if (!interval || interval.kind !== "idle") {
          throw new Error("This idle interval is no longer available.");
        }
        if (!Array.isArray(reasons) || reasons.length === 0) {
          throw new Error("Choose at least one distraction reason.");
        }

        const usedReasons = new Set(
          current.distractionLogs
            .filter((log) => log.intervalId === intervalId)
            .map((log) => log.reasonCode),
        );
        const createdAt = Date.now();
        const logs = reasons.map(({ reasonCode, note }) => {
          if (!isDistractionReasonCode(reasonCode)) {
            throw new Error("Choose a valid distraction reason.");
          }
          if (usedReasons.has(reasonCode)) {
            throw new Error("This reason is already saved for the interval.");
          }
          usedReasons.add(reasonCode);
          return {
            id: crypto.randomUUID(),
            intervalId,
            reasonCode,
            note: normalizeDistractionNote(note),
            userId: null,
            createdAt,
            updatedAt: createdAt,
          } satisfies DistractionLog;
        });
        const previousState = get();

        try {
          set((state) => {
            state.distractionLogs.push(...logs);
            const progress =
              state.idleReminderProgress[intervalId] ??
              createIdleReminderProgress(interval.startedAt);
            state.idleReminderProgress[intervalId] = {
              ...progress,
              acknowledged: true,
            };
          });
        } catch (error) {
          try {
            set(previousState, true);
          } catch {
            // The original storage error is the one the caller needs to handle.
          }
          throw error;
        }

        return logs;
      },

      editDistractionLog: (logId, changes) => {
        const current = get();
        const existing = current.distractionLogs.find(
          (log) => log.id === logId,
        );
        if (!existing)
          throw new Error("This distraction reason no longer exists.");
        const interval = current.trackedIntervals.find(
          (trackedInterval) => trackedInterval.id === existing.intervalId,
        );
        if (!interval || interval.kind !== "idle") {
          throw new Error(
            "This distraction reason is not linked to idle time.",
          );
        }

        const reasonCode = changes.reasonCode ?? existing.reasonCode;
        if (!isDistractionReasonCode(reasonCode)) {
          throw new Error("Choose a valid distraction reason.");
        }
        if (
          current.distractionLogs.some(
            (log) =>
              log.id !== existing.id &&
              log.intervalId === existing.intervalId &&
              log.reasonCode === reasonCode,
          )
        ) {
          throw new Error("This reason is already saved for the interval.");
        }
        const note = Object.hasOwn(changes, "note")
          ? normalizeDistractionNote(changes.note)
          : existing.note;
        const updatedAt = Date.now();
        const updatedLog = { ...existing, reasonCode, note, updatedAt };
        const previousState = get();

        try {
          set((state) => {
            const index = state.distractionLogs.findIndex(
              (log) => log.id === logId,
            );
            if (index < 0)
              throw new Error("This distraction reason no longer exists.");
            state.distractionLogs[index] = updatedLog;
            const progress =
              state.idleReminderProgress[existing.intervalId] ??
              createIdleReminderProgress(interval.startedAt);
            state.idleReminderProgress[existing.intervalId] = {
              ...progress,
              acknowledged: true,
            };
          });
        } catch (error) {
          try {
            set(previousState, true);
          } catch {
            // The original storage error is the one the caller needs to handle.
          }
          throw error;
        }

        return updatedLog;
      },

      removeDistractionLog: (logId) => {
        const current = get();
        if (!current.distractionLogs.some((log) => log.id === logId)) {
          throw new Error("This distraction reason no longer exists.");
        }
        const previousState = get();

        try {
          set((state) => {
            state.distractionLogs = state.distractionLogs.filter(
              (log) => log.id !== logId,
            );
          });
        } catch (error) {
          try {
            set(previousState, true);
          } catch {
            // The original storage error is the one the caller needs to handle.
          }
          throw error;
        }
      },

      dismissIdleReminder: (intervalId) => {
        const current = get();
        const interval = current.trackedIntervals.find(
          (trackedInterval) =>
            trackedInterval.id === intervalId &&
            trackedInterval.kind === "idle" &&
            trackedInterval.endedAt === null,
        );
        if (!interval)
          throw new Error("This idle reminder is no longer active.");
        const previousState = get();

        try {
          set((state) => {
            const progress =
              state.idleReminderProgress[intervalId] ??
              createIdleReminderProgress(interval.startedAt);
            state.idleReminderProgress[intervalId] = {
              ...progress,
              acknowledged: true,
            };
          });
        } catch (error) {
          try {
            set(previousState, true);
          } catch {
            // The original storage error is the one the caller needs to handle.
          }
          throw error;
        }
      },

      removeSession: (id) =>
        set((state) => {
          state.sessions = state.sessions.filter((s) => s.id !== id);
          const openOverrun = state.trackedIntervals.some(
            (interval) =>
              interval.kind === "overrun" &&
              interval.sessionId === id &&
              interval.endedAt === null,
          );
          state.trackedIntervals = state.trackedIntervals.filter(
            (interval) =>
              interval.kind !== "overrun" || interval.sessionId !== id,
          );
          if (state.lastCompletedSession?.id === id) {
            state.lastCompletedSession = null;
            state.reflectionDraft = "";
          }
          if (openOverrun) {
            state.trackedIntervals = openTrackedInterval(
              state.trackedIntervals,
              "idle",
              Date.now(),
            );
          }
        }),

      clearLastCompletedSession: () => {
        const pending = get().lastCompletedSession;
        if (pending) {
          get().resolvePendingSession(
            pending.id,
            Date.now(),
            createStableTimerTransitionId(
              `session:${pending.id}:reflection-resolved`,
            ),
          );
        }
      },
    })),
    createPersistOptions<SessionHistoryStore>({
      name: "session-history-storage",
      version: 5,
      migrate: (state, version) => {
        const persisted = state as Partial<SessionHistoryStore> | null;
        if (!persisted) return state as SessionHistoryStore;
        persisted.idleReminderProgress ??= {};
        persisted.distractionLogs ??= [];
        Object.values(persisted.idleReminderProgress).forEach((progress) => {
          if (!progress || typeof progress !== "object") return;
          progress.acknowledged ??= false;
          progress.notificationAttempted ??= false;
        });
        if (version < 4) {
          persisted.sessions?.forEach((session) => {
            session.createdAt ??= session.completedAt;
            session.updatedAt ??= session.completedAt;
          });
          if (persisted.lastCompletedSession) {
            persisted.lastCompletedSession.createdAt ??=
              persisted.lastCompletedSession.completedAt;
            persisted.lastCompletedSession.updatedAt ??=
              persisted.lastCompletedSession.completedAt;
          }
          persisted.trackedIntervals?.forEach((interval) => {
            interval.createdAt ??= interval.startedAt;
            interval.updatedAt ??= interval.startedAt;
          });
        }
        return persisted as SessionHistoryStore;
      },
    }),
  ),
);

/*-------------------------------------
| SESSION HISTORY - QUERY UTILITIES
|--------------------------------------
|
*/

/**
 * Returns sessions completed within the given date range.
 *
 * @param from - Start timestamp (inclusive).
 * @param to - End timestamp (inclusive).
 * @returns {CompletedSession[]} Sessions within the range.
 */
export const getSessionsByDateRange = (
  from: number,
  to: number,
): CompletedSession[] => {
  const { sessions } = useSessionHistoryStore.getState();
  return sessions.filter((s) => s.completedAt >= from && s.completedAt <= to);
};

/**
 * Returns sessions completed on the given calendar day (local time).
 *
 * @param date - The date to query.
 * @returns {CompletedSession[]} Sessions completed on that day.
 */
export const getSessionsByDay = (date: Date): CompletedSession[] => {
  const startOfDay = new Date(
    date.getFullYear(),
    date.getMonth(),
    date.getDate(),
  ).getTime();
  const endOfDay = new Date(
    date.getFullYear(),
    date.getMonth(),
    date.getDate(),
    23,
    59,
    59,
    999,
  ).getTime();
  return getSessionsByDateRange(startOfDay, endOfDay);
};

/**
 * Returns total focus time in seconds for the given date range.
 *
 * @param from - Start timestamp (inclusive).
 * @param to - End timestamp (inclusive).
 * @returns {number} Total focus seconds.
 */
export const getTotalFocusTime = (from: number, to: number): number => {
  const sessions = getSessionsByDateRange(from, to);
  return sessions
    .filter((s) => s.sessionType === "Focus")
    .reduce((sum, s) => sum + s.durationInSeconds, 0);
};

/**
 * Returns the progress time of the currently running focus timer, if any.
 * Returns 0 if the timer is not running or the current session is not Focus.
 */
export function getRunningTimerProgress(): number {
  const { timerRunning, timerPaused, sessionProgressInSeconds } =
    useCountdownTimerStore.getState();
  const { currentSessionType } = useSessionStore.getState();
  const { lastCompletedSession } = useSessionHistoryStore.getState();
  if (
    timerRunning &&
    !timerPaused &&
    currentSessionType === "Focus" &&
    !lastCompletedSession
  ) {
    return sessionProgressInSeconds;
  }
  return 0;
}

/**
 * Returns total focus time including the currently running timer if applicable.
 *
 * @param from - Start timestamp (inclusive).
 * @param to - End timestamp (inclusive).
 * @returns {number} Total focus seconds including running timer.
 */
export const getTotalFocusTimeWithRunning = (
  from: number,
  to: number,
): number => {
  return getTotalFocusTime(from, to) + getRunningTimerProgress();
};

/**
 * React hook that returns total focus time and re-renders when the timer
 * state or session history changes.
 *
 * @param from - Start timestamp (inclusive).
 * @param to - End timestamp (inclusive).
 * @returns {number} Total focus seconds including running timer.
 */
export function useGetTotalFocusTime(from: number, to: number): number {
  const sessions = useSessions();
  const timerRunning = useTimerRunning();
  const timerPaused = useTimerPaused();
  const sessionProgress = useSessionProgressInSeconds();
  const currentSessionType = useCurrentSessionType();
  const lastCompletedSession = useLastCompletedSession();

  const completedTime = sessions
    .filter(
      (s) =>
        s.sessionType === "Focus" &&
        s.completedAt >= from &&
        s.completedAt <= to,
    )
    .reduce((sum, s) => sum + s.durationInSeconds, 0);

  const now = Date.now();
  const runningProgress =
    timerRunning &&
    !timerPaused &&
    currentSessionType === "Focus" &&
    !lastCompletedSession &&
    now >= from &&
    now <= to
      ? sessionProgress
      : 0;

  return completedTime + runningProgress;
}

/**
 * React hook that returns an array of focus times for multiple date ranges,
 * subscribing to timer and session changes. Useful for chart components.
 * The running timer elapsed time is only added to the range that includes
 * the current moment (today), not to all ranges.
 *
 * @param ranges - Array of { start, end } timestamp pairs.
 * @returns {number[]} Focus time in seconds for each range.
 */
export function useGetTotalFocusTimeForRanges(
  ranges: { start: number; end: number }[],
): number[] {
  const sessions = useSessions();
  const timerRunning = useTimerRunning();
  const timerPaused = useTimerPaused();
  const sessionProgress = useSessionProgressInSeconds();
  const currentSessionType = useCurrentSessionType();
  const lastCompletedSession = useLastCompletedSession();

  const now = Date.now();
  const runningProgress =
    timerRunning &&
    !timerPaused &&
    currentSessionType === "Focus" &&
    !lastCompletedSession
      ? sessionProgress
      : 0;

  return ranges.map((range) => {
    const completedTime = sessions
      .filter(
        (s) =>
          s.sessionType === "Focus" &&
          s.completedAt >= range.start &&
          s.completedAt <= range.end,
      )
      .reduce((sum, s) => sum + s.durationInSeconds, 0);
    // Only add running progress time to the range that includes now (today)
    const isCurrentRange = now >= range.start && now <= range.end;
    return completedTime + (isCurrentRange ? runningProgress : 0);
  });
}

/**
 * Returns session count by type for the given date range.
 *
 * @param from - Start timestamp (inclusive).
 * @param to - End timestamp (inclusive).
 * @returns {{ Focus: number, "Short Break": number, "Long Break": number }}
 */
export const getSessionCountsByType = (
  from: number,
  to: number,
): Record<CountdownSession, number> => {
  const sessions = getSessionsByDateRange(from, to);
  const counts: Record<CountdownSession, number> = {
    Focus: 0,
    "Short Break": 0,
    "Long Break": 0,
  };
  for (const session of sessions) {
    counts[session.sessionType]++;
  }
  return counts;
};

/*-------------------------------------
| SESSION HISTORY - STORE EXPORTS
|--------------------------------------
|
*/

// STATES

export const useSessions = () =>
  useSessionHistoryStore((state) => state.sessions);

export const useLastCompletedSession = () =>
  useSessionHistoryStore((state) => state.lastCompletedSession);

export const useTrackedIntervals = () =>
  useSessionHistoryStore((state) => state.trackedIntervals);

export const useIdleReminderProgress = () =>
  useSessionHistoryStore((state) => state.idleReminderProgress);

export const useDistractionLogs = () =>
  useSessionHistoryStore((state) => state.distractionLogs);

export const useReflectionDraft = () =>
  useSessionHistoryStore((state) => state.reflectionDraft);

// ACTIONS

export const useAddSession = () =>
  useSessionHistoryStore((state) => state.addSession);

export const useCompleteSession = () =>
  useSessionHistoryStore((state) => state.completeSession);

export const useInitializeTracking = () =>
  useSessionHistoryStore((state) => state.initializeTracking);

export const useStartIdleInterval = () =>
  useSessionHistoryStore((state) => state.startIdleInterval);

export const useCloseIdleInterval = () =>
  useSessionHistoryStore((state) => state.closeIdleInterval);

export const useResolvePendingSession = () =>
  useSessionHistoryStore((state) => state.resolvePendingSession);

export const useSetReflectionDraft = () =>
  useSessionHistoryStore((state) => state.setReflectionDraft);

export const useRemoveSession = () =>
  useSessionHistoryStore((state) => state.removeSession);

export const useClearLastCompletedSession = () =>
  useSessionHistoryStore((state) => state.clearLastCompletedSession);
