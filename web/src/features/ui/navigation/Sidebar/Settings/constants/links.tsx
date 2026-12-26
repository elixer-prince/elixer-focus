import { CalendarDays, Clock3, Palette, Timer } from "lucide-react";

export const settingsLinks = [
  {
    label: "Calendar",
    to: "/settings/calendar",
    icon: (
      <CalendarDays
        className="size-(--sidebar-icon-size) shrink-0"
        aria-hidden="true"
        focusable="false"
      />
    ),
  },
  {
    label: "Timer",
    to: "/settings/timer",
    icon: (
      <Timer
        className="size-(--sidebar-icon-size) shrink-0"
        aria-hidden="true"
        focusable="false"
      />
    ),
  },
  {
    label: "Time Format",
    to: "/settings/time-format",
    icon: (
      <Clock3
        className="size-(--sidebar-icon-size) shrink-0"
        aria-hidden="true"
        focusable="false"
      />
    ),
  },
  {
    label: "Themes",
    to: "/settings/themes",
    icon: (
      <Palette
        className="size-(--sidebar-icon-size) shrink-0"
        aria-hidden="true"
        focusable="false"
      />
    ),
  },
];
