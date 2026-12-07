export const getCurrentTimestamp = (): number => Date.now();

export function convertMinutesToSeconds(minutes: number): number {
  return minutes * 60;
}

export function convertMinutesToMilliseconds(minutes: number): number {
  return convertMinutesToSeconds(minutes) * 1000;
}

export function convertSecondsToMinutes(seconds: number): number {
  return seconds / 60;
}

export function convertSecondsToMilliseconds(seconds: number): number {
  return seconds * 1000;
}

export function convertMillisecondsToSeconds(milliseconds: number): number {
  return milliseconds / 1000;
}

export type TimestampedEntity = {
  id?: string;
  createdAt?: number;
  updatedAt?: number;
};

const stableEntityJson = (entity: TimestampedEntity) => {
  const rest: Record<string, unknown> = {};
  Object.keys(entity)
    .filter((key) => key !== "createdAt" && key !== "updatedAt")
    .sort()
    .forEach((key) => {
      rest[key] = (entity as Record<string, unknown>)[key];
    });
  return JSON.stringify(rest);
};

const stampTimestamps = <T extends TimestampedEntity>(
  entity: T,
  before: T | undefined,
  now: number,
): T => {
  const createdAt = entity.createdAt ?? before?.createdAt ?? now;
  const contentChanged = before
    ? stableEntityJson(entity) !== stableEntityJson(before)
    : true;
  const updatedAt = contentChanged
    ? now
    : (entity.updatedAt ?? before?.updatedAt ?? createdAt);
  return { ...entity, createdAt, updatedAt } as T;
};

export const stampSyncedEntities = <T extends TimestampedEntity>(
  previous: T[],
  next: T[],
  now: number,
): T[] => {
  const previousById = new Map(previous.map((entity) => [entity.id, entity]));
  return next.map((entity) =>
    stampTimestamps(entity, previousById.get(entity.id), now),
  );
};

export const stampSyncedSingleton = <T extends TimestampedEntity>(
  previous: T | null | undefined,
  next: T,
  now: number,
): T => stampTimestamps(next, previous ?? undefined, now);
