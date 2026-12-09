import type { TrackedIntervalKind } from "@/features/countdown-timer/types/tracked-interval";

const hashPart = (value: string, seed: number) => {
  let hash = seed >>> 0;
  for (let index = 0; index < value.length; index += 1) {
    hash ^= value.charCodeAt(index);
    hash = Math.imul(hash, 0x01000193);
  }
  return (hash >>> 0).toString(16).padStart(8, "0");
};

const deterministicUuid = (value: string) => {
  const hex = [
    hashPart(value, 0x811c9dc5),
    hashPart(value, 0x9e3779b9),
    hashPart(value, 0x85ebca6b),
    hashPart(value, 0xc2b2ae35),
  ].join("");
  const versioned = `${hex.slice(0, 12)}8${hex.slice(13)}`;
  const variant = ((parseInt(versioned[16], 16) & 0x03) | 0x08).toString(16);
  const normalized = `${versioned.slice(0, 16)}${variant}${versioned.slice(17)}`;

  return `${normalized.slice(0, 8)}-${normalized.slice(8, 12)}-${normalized.slice(12, 16)}-${normalized.slice(16, 20)}-${normalized.slice(20)}`;
};

export const createStableTimerTransitionId = (identity: string) =>
  deterministicUuid(`timer-transition:${identity}`);

export const createTrackedIntervalId = (
  transitionId: string,
  kind: TrackedIntervalKind,
) => deterministicUuid(`tracked-interval:${transitionId}:${kind}`);
