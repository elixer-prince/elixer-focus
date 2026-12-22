import type { TrackedInterval } from "@/features/countdown-timer/types/tracked-interval";
import {
  DISTRACTION_REASONS,
  type DistractionLog,
  type DistractionReasonCode,
} from "@/features/countdown-timer/types/distraction-log";

export type DistractionReasonSummary = {
  reasonCode: DistractionReasonCode;
  label: string;
  occurrenceCount: number;
  durationSeconds: number;
};

export type IdleIntervalDayRow = {
  interval: TrackedInterval;
  startAt: number;
  endAt: number;
  durationSeconds: number;
  logs: DistractionLog[];
};

const reasonOrder = new Map(
  DISTRACTION_REASONS.map((reason, index) => [reason.code, index]),
);

export const isDistractionReasonCode = (
  value: unknown,
): value is DistractionReasonCode =>
  typeof value === "string" && reasonOrder.has(value as DistractionReasonCode);

export const getDistractionReasonLabel = (reasonCode: DistractionReasonCode) =>
  DISTRACTION_REASONS.find((reason) => reason.code === reasonCode)?.label ??
  reasonCode;

export const normalizeDistractionNote = (value: unknown): string | null => {
  if (value === undefined || value === null) return null;
  if (typeof value !== "string") {
    throw new Error("Notes must be text.");
  }
  if (value.length > 500) {
    throw new Error("Notes must be 500 characters or fewer.");
  }
  return value.trim().length === 0 ? null : value;
};

export const getIdleIntervalRowsForDay = (
  intervals: TrackedInterval[],
  logs: DistractionLog[],
  date: Date,
  now = Date.now(),
): IdleIntervalDayRow[] => {
  const dayStart = new Date(
    date.getFullYear(),
    date.getMonth(),
    date.getDate(),
  ).getTime();
  const nextDayStart = new Date(
    date.getFullYear(),
    date.getMonth(),
    date.getDate() + 1,
  ).getTime();
  const logsByInterval = new Map<string, DistractionLog[]>();

  for (const log of logs) {
    const intervalLogs = logsByInterval.get(log.intervalId) ?? [];
    intervalLogs.push(log);
    logsByInterval.set(log.intervalId, intervalLogs);
  }

  return intervals
    .filter((interval) => interval.kind === "idle")
    .flatMap((interval) => {
      const startAt = Math.max(interval.startedAt, dayStart);
      const endAt = Math.min(interval.endedAt ?? now, nextDayStart);
      if (endAt <= startAt) return [];

      const intervalLogs = [...(logsByInterval.get(interval.id) ?? [])].sort(
        (left, right) =>
          (reasonOrder.get(left.reasonCode) ?? Number.MAX_SAFE_INTEGER) -
          (reasonOrder.get(right.reasonCode) ?? Number.MAX_SAFE_INTEGER),
      );

      return [
        {
          interval,
          startAt,
          endAt,
          durationSeconds: Math.floor((endAt - startAt) / 1_000),
          logs: intervalLogs,
        },
      ];
    })
    .sort((left, right) => left.interval.startedAt - right.interval.startedAt);
};

export const getDistractionReasonSummary = (
  intervals: TrackedInterval[],
  logs: DistractionLog[],
  startAt = Number.NEGATIVE_INFINITY,
  endAt = Date.now(),
  now = Date.now(),
): DistractionReasonSummary[] => {
  const idleIntervals = new Map(
    intervals
      .filter((interval) => interval.kind === "idle")
      .map((interval) => [interval.id, interval]),
  );
  const summaries = new Map<
    DistractionReasonCode,
    { intervalIds: Set<string>; durationMilliseconds: number }
  >();

  for (const log of logs) {
    const interval = idleIntervals.get(log.intervalId);
    if (!interval) continue;

    const overlapStart = Math.max(interval.startedAt, startAt);
    const overlapEnd = Math.min(interval.endedAt ?? now, endAt);
    if (overlapEnd <= overlapStart) continue;

    const summary = summaries.get(log.reasonCode) ?? {
      intervalIds: new Set<string>(),
      durationMilliseconds: 0,
    };
    if (!summary.intervalIds.has(interval.id)) {
      summary.intervalIds.add(interval.id);
      summary.durationMilliseconds += overlapEnd - overlapStart;
    }
    summaries.set(log.reasonCode, summary);
  }

  return [...summaries.entries()]
    .map(([reasonCode, summary]) => ({
      reasonCode,
      label: getDistractionReasonLabel(reasonCode),
      occurrenceCount: summary.intervalIds.size,
      durationSeconds: Math.floor(summary.durationMilliseconds / 1_000),
      durationMilliseconds: summary.durationMilliseconds,
    }))
    .sort(
      (left, right) =>
        right.durationMilliseconds - left.durationMilliseconds ||
        right.occurrenceCount - left.occurrenceCount ||
        (reasonOrder.get(left.reasonCode) ?? 0) -
          (reasonOrder.get(right.reasonCode) ?? 0),
    )
    .map(
      ({ durationMilliseconds: _durationMilliseconds, ...summary }) => summary,
    );
};
