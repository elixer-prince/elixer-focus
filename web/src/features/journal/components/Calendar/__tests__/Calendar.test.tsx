import { afterEach, describe, expect, it, vi } from "vitest";

import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";

import { subMonths } from "date-fns";

import JournalCalendar from "@/features/journal/components/Calendar/Index";

const mockSessions: Array<{
  id: string;
  sessionType: "Focus" | "Short Break" | "Long Break";
  durationInSeconds: number;
  completedAt: number;
}> = [];
const mockEntries: Array<{
  id: string;
  date: string;
  userId: string | null;
  content: string;
  createdAt: number;
  updatedAt: number;
}> = [];
const mockNotes: Array<{
  id: string;
  dailyEntryId: string;
  userId: string | null;
  title: string;
  content: string;
  sessionId: string | null;
  noteType: string;
  createdAt: number;
  updatedAt: number;
}> = [];

vi.mock("@/features/journal/stores/journal-store", () => {
  return {
    useEntries: () => mockEntries,
    useNotes: () => mockNotes,
    useJournalStore: {
      getState: () => ({ entries: mockEntries, notes: mockNotes }),
      setState: vi.fn(),
    },
  };
});

vi.mock("@/features/countdown-timer/stores/session-history-store", () => ({
  useSessions: () => mockSessions,
}));

afterEach(() => {
  vi.clearAllMocks();
  mockSessions.length = 0;
  mockEntries.length = 0;
  mockNotes.length = 0;
});

describe("Journal Calendar", () => {
  const onSelectDate = vi.fn();

  it("renders the current month name", () => {
    render(
      <JournalCalendar onSelectDate={onSelectDate} selectedDate={undefined} />,
    );

    const now = new Date();
    const monthName = now.toLocaleString("en", { month: "long" });
    expect(screen.getByText(new RegExp(monthName, "i"))).toBeInTheDocument();
  });

  it("renders navigation buttons", () => {
    render(
      <JournalCalendar onSelectDate={onSelectDate} selectedDate={undefined} />,
    );

    const buttons = screen.getAllByRole("button");
    expect(buttons.length).toBeGreaterThanOrEqual(2);
  });

  it("renders day cells in the calendar grid", () => {
    render(
      <JournalCalendar onSelectDate={onSelectDate} selectedDate={undefined} />,
    );

    const gridCells = screen.getAllByRole("gridcell");
    expect(gridCells.length).toBeGreaterThan(0);
  });

  it("marks days with entries that have content", () => {
    const today = new Date();
    const todayStr = today.toISOString().slice(0, 10);
    mockEntries.push({
      id: "1",
      date: todayStr,
      userId: null,
      content: "test",
      createdAt: 1000,
      updatedAt: 1000,
    });

    render(
      <JournalCalendar onSelectDate={onSelectDate} selectedDate={today} />,
    );

    const dayWithEntry = document.querySelector(".day-with-entry");
    expect(dayWithEntry).toBeInTheDocument();
  });

  it("marks days with focus sessions even without journal content", () => {
    const focusDate = new Date();
    focusDate.setHours(12, 0, 0, 0);
    mockSessions.push({
      id: "focus-session",
      sessionType: "Focus",
      durationInSeconds: 1500,
      completedAt: focusDate.getTime(),
    });

    render(
      <JournalCalendar onSelectDate={onSelectDate} selectedDate={undefined} />,
    );

    expect(
      document.querySelector(".day-with-focus-session"),
    ).toBeInTheDocument();
  });

  it("shows separate dots for focus sessions and journal entries", () => {
    const date = new Date();
    date.setHours(12, 0, 0, 0);
    const dateString = `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
    mockEntries.push({
      id: "entry-1",
      date: dateString,
      userId: null,
      content: "Journal content",
      createdAt: 1000,
      updatedAt: 1000,
    });
    mockSessions.push({
      id: "focus-session",
      sessionType: "Focus",
      durationInSeconds: 1500,
      completedAt: date.getTime(),
    });

    render(
      <JournalCalendar onSelectDate={onSelectDate} selectedDate={undefined} />,
    );

    expect(
      document.querySelector(".day-with-entry.day-with-focus-session"),
    ).toBeInTheDocument();
    expect(screen.getByText("Focus session")).toBeInTheDocument();
    expect(screen.getByText("Journal entry")).toBeInTheDocument();
    expect(
      screen.getByText("Focus session").previousElementSibling,
    ).toHaveClass("focus-indicator-color");
    expect(
      screen.getByText("Journal entry").previousElementSibling,
    ).toHaveClass("bg-secondary");
    const calendarStyles = document.querySelector(
      ".journal-calendar style",
    )?.textContent;
    expect(calendarStyles).toContain(
      "--focus-indicator-color: color-mix(in srgb, var(--color-primary) 55%, var(--color-base-content));",
    );
    expect(calendarStyles).toContain(
      ".day-with-entry.day-with-focus-session::before",
    );
    expect(calendarStyles).toContain(
      ".day-with-entry.day-with-focus-session::after",
    );
    expect(calendarStyles).toContain("left: calc(50% - 7px);");
    expect(calendarStyles).toContain("left: calc(50% + 2px);");
  });

  it("does not mark days with empty content", () => {
    const today = new Date();
    const todayStr = today.toISOString().slice(0, 10);
    mockEntries.push({
      id: "1",
      date: todayStr,
      userId: null,
      content: "",
      createdAt: 1000,
      updatedAt: 1000,
    });

    render(
      <JournalCalendar onSelectDate={onSelectDate} selectedDate={today} />,
    );

    const dayWithEntry = document.querySelector(".day-with-entry");
    expect(dayWithEntry).not.toBeInTheDocument();
  });

  it("does not mark days with whitespace-only content", () => {
    const today = new Date();
    const todayStr = today.toISOString().slice(0, 10);
    mockEntries.push({
      id: "1",
      date: todayStr,
      userId: null,
      content: "   ",
      createdAt: 1000,
      updatedAt: 1000,
    });

    render(
      <JournalCalendar onSelectDate={onSelectDate} selectedDate={today} />,
    );

    const dayWithEntry = document.querySelector(".day-with-entry");
    expect(dayWithEntry).not.toBeInTheDocument();
  });

  it("marks days with notes that have content", () => {
    const today = new Date();
    const todayStr = today.toISOString().slice(0, 10);
    mockEntries.push({
      id: "entry-1",
      date: todayStr,
      userId: null,
      content: "",
      createdAt: 1000,
      updatedAt: 1000,
    });
    mockNotes.push({
      id: "note-1",
      dailyEntryId: "entry-1",
      userId: null,
      title: "Test Note",
      content: "Some note content",
      sessionId: null,
      noteType: "quick",
      createdAt: 1000,
      updatedAt: 1000,
    });

    render(
      <JournalCalendar onSelectDate={onSelectDate} selectedDate={today} />,
    );

    const dayWithEntry = document.querySelector(".day-with-entry");
    expect(dayWithEntry).toBeInTheDocument();
  });

  it("marks days with notes that have only a title", () => {
    const today = new Date();
    const todayStr = today.toISOString().slice(0, 10);
    mockEntries.push({
      id: "entry-1",
      date: todayStr,
      userId: null,
      content: "",
      createdAt: 1000,
      updatedAt: 1000,
    });
    mockNotes.push({
      id: "note-1",
      dailyEntryId: "entry-1",
      userId: null,
      title: "Test Note",
      content: "",
      sessionId: null,
      noteType: "quick",
      createdAt: 1000,
      updatedAt: 1000,
    });

    render(
      <JournalCalendar onSelectDate={onSelectDate} selectedDate={today} />,
    );

    const dayWithEntry = document.querySelector(".day-with-entry");
    expect(dayWithEntry).toBeInTheDocument();
  });

  it("does not mark days with notes that have empty content and title", () => {
    const today = new Date();
    const todayStr = today.toISOString().slice(0, 10);
    mockEntries.push({
      id: "entry-1",
      date: todayStr,
      userId: null,
      content: "",
      createdAt: 1000,
      updatedAt: 1000,
    });
    mockNotes.push({
      id: "note-1",
      dailyEntryId: "entry-1",
      userId: null,
      title: "",
      content: "",
      sessionId: null,
      noteType: "quick",
      createdAt: 1000,
      updatedAt: 1000,
    });

    render(
      <JournalCalendar onSelectDate={onSelectDate} selectedDate={today} />,
    );

    const dayWithEntry = document.querySelector(".day-with-entry");
    expect(dayWithEntry).not.toBeInTheDocument();
  });

  it("hides Today button when viewing current month", () => {
    render(
      <JournalCalendar onSelectDate={onSelectDate} selectedDate={new Date()} />,
    );

    expect(screen.queryByText("Today")).not.toBeInTheDocument();
  });

  it("selects today's date when Today button is clicked", async () => {
    const user = userEvent.setup();
    render(
      <JournalCalendar onSelectDate={onSelectDate} selectedDate={undefined} />,
    );

    const now = new Date();

    const previousButton = screen.getAllByRole("button")[0];
    await user.click(previousButton);

    const previousMonth = subMonths(now, 1);
    const previousMonthName = previousMonth.toLocaleString("en", {
      month: "long",
    });
    await waitFor(() => {
      expect(
        screen.getByText(new RegExp(previousMonthName, "i")),
      ).toBeInTheDocument();
    });

    const todayButton = await screen.findByText("Today");
    await user.click(todayButton);

    expect(onSelectDate).toHaveBeenCalledWith(expect.any(Date));
    const calledDate = onSelectDate.mock.calls[0][0];
    expect(calledDate.getDate()).toBe(now.getDate());
    expect(calledDate.getMonth()).toBe(now.getMonth());
    expect(calledDate.getFullYear()).toBe(now.getFullYear());
  });
});
