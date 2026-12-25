import type { IconType } from "react-icons";
import {
  FiBookOpen,
  FiCalendar,
  FiClock,
  FiHome,
  FiRadio,
  FiUser,
  FiZap,
} from "react-icons/fi";

export const defaultLinks: {
  to: string;
  icon: IconType;
  label: string;
}[] = [
  {
    to: "/my/timer",
    icon: FiClock,
    label: "Timer",
  },
  {
    to: "/",
    icon: FiHome,
    label: "Feed",
  },
  {
    to: "/live",
    icon: FiRadio,
    label: "Live",
  },
  {
    to: "/my/journal",
    icon: FiBookOpen,
    label: "Journal",
  },
  {
    to: "/my/brain-dump",
    icon: FiZap,
    label: "Brain dump",
  },
  {
    to: "/my/calendar",
    icon: FiCalendar,
    label: "Calendar",
  },
  {
    to: "/my/profile",
    icon: FiUser,
    label: "Profile",
  },
];
