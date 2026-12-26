import type { LucideIcon } from "lucide-react";
import {
  BookOpen,
  CalendarDays,
  Clock3,
  House,
  Radio,
  UserRound,
  Zap,
} from "lucide-react";

type DefaultLink = {
  to: string;
  icon: LucideIcon;
  label: string;
};

type DefaultLinkSection = {
  label: string;
  links: DefaultLink[];
};

export const defaultLinkSections: DefaultLinkSection[] = [
  {
    label: "Social",
    links: [
      {
        to: "/",
        icon: House,
        label: "Home",
      },
      {
        to: "/live",
        icon: Radio,
        label: "Live",
      },
    ],
  },
  {
    label: "Focus",
    links: [
      {
        to: "/my/timer",
        icon: Clock3,
        label: "Timer",
      },
    ],
  },
  {
    label: "Personal",
    links: [
      {
        to: "/my/journal",
        icon: BookOpen,
        label: "Journal",
      },
      {
        to: "/my/brain-dump",
        icon: Zap,
        label: "Brain dump",
      },
      {
        to: "/my/calendar",
        icon: CalendarDays,
        label: "Calendar",
      },
      {
        to: "/my/profile",
        icon: UserRound,
        label: "Profile",
      },
    ],
  },
];
