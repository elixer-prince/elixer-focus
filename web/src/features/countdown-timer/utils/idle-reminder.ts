import { formatLocalDate } from "@/features/calendar/utils/calendar-date";
import {
  getAwakeWindowSegments,
  getDailySleepPlan,
} from "@/features/sleep-schedule/utils/sleep-schedule";

export const getAwakeMilliseconds = (
  fromAt: number,
  toAt: number,
  sleepScheduleSettings: unknown,
  intervalStartedAt = fromAt,
) => {
  if (!Number.isFinite(fromAt) || !Number.isFinite(toAt) || toAt <= fromAt) {
    return 0;
  }

  const intervalStartDate = formatLocalDate(new Date(intervalStartedAt));
  const startDate = formatLocalDate(new Date(fromAt));
  const endDate = formatLocalDate(new Date(toAt));
  if (!getDailySleepPlan(sleepScheduleSettings, intervalStartDate)) {
    return toAt - fromAt;
  }

  return getAwakeWindowSegments(
    sleepScheduleSettings,
    startDate,
    endDate,
  ).reduce((total, segment) => {
    const overlapStart = Math.max(fromAt, segment.startAt);
    const overlapEnd = Math.min(toAt, segment.endAt);
    return total + Math.max(0, overlapEnd - overlapStart);
  }, 0);
};

export const getVisibleAwakeMilliseconds = getAwakeMilliseconds;
