import dayjs from "dayjs";
import type { TimeFormat } from "@/stores/date";

const timePatterns: Record<TimeFormat, string> = {
  "12h": "hh:mm A",
  "24h": "HH:mm",
};

export const formatTimerEndTime = (
  endAt: string,
  timeFormat: TimeFormat,
  now = new Date(),
): string | null => {
  const endDate = dayjs(endAt);
  if (!endDate.isValid()) return null;

  const currentDate = dayjs(now);
  const time = endDate.format(timePatterns[timeFormat]);

  if (endDate.isSame(currentDate, "day")) return `Ends at ${time}`;

  const datePattern =
    endDate.year() === currentDate.year() ? "MMM D" : "MMM D, YYYY";
  const date = endDate.format(datePattern);
  return `Ends ${date} at ${time}`;
};
