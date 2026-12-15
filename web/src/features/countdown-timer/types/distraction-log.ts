export const DISTRACTION_REASONS = [
  { code: "phone-social", label: "Phone or social" },
  { code: "messages-calls", label: "Messages or calls" },
  { code: "web-browsing", label: "Web browsing" },
  { code: "unexpected-interruption", label: "Unexpected interruption" },
  { code: "household-task", label: "Household task" },
  { code: "task-switching", label: "Task switching" },
  { code: "low-energy", label: "Low energy" },
] as const;

export type DistractionReasonCode =
  (typeof DISTRACTION_REASONS)[number]["code"];

export type DistractionLog = {
  id: string;
  intervalId: string;
  reasonCode: DistractionReasonCode;
  note: string | null;
  userId: string | null;
  createdAt: number;
  updatedAt: number;
};

export type DistractionReasonInput = {
  reasonCode: DistractionReasonCode;
  note?: string | null;
};

export type DistractionLogChanges = {
  reasonCode?: DistractionReasonCode;
  note?: string | null;
};
