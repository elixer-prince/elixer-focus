import {
  MdCalendarMonth,
  MdPalette,
  MdTimer,
  MdAccessTime,
} from "react-icons/md";

export const settingsLinks = [
  {
    label: "Calendar",
    to: "/settings/calendar",
    icon: (
      <MdCalendarMonth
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
      <MdTimer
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
      <MdAccessTime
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
      <MdPalette
        className="size-(--sidebar-icon-size) shrink-0"
        aria-hidden="true"
        focusable="false"
      />
    ),
  },
];
