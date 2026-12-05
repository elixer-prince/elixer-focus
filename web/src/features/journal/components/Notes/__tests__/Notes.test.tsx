import { afterEach, describe, expect, it, vi } from "vitest";

import { render, screen, fireEvent } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { createContext, useCallback, useContext, useState } from "react";

import NotesSection from "@/features/journal/components/Notes/Index";

const defaultEntries = [
  {
    id: "entry-1",
    date: "2026-01-15",
    userId: null,
    content: "",
    createdAt: 1000,
    updatedAt: 1000,
  },
];
const defaultNotes = [
  {
    id: "note-1",
    dailyEntryId: "entry-1",
    userId: null,
    title: "Test Note",
    content: "Note content",
    imageUrls: [],
    sessionId: null,
    noteType: "quick",
    createdAt: 1000,
    updatedAt: 1000,
  },
];

const createNoteFn = vi.fn();
const updateNoteFn = vi.fn();
const deleteNoteFn = vi.fn();

type MockStoreValue = {
  entries: typeof defaultEntries;
  notes: typeof defaultNotes;
  deleteNote: (noteId: string) => void;
};

const MockStoreContext = createContext<MockStoreValue | null>(null);

function MockStoreProvider({
  children,
  initialNotes = defaultNotes,
}: {
  children: React.ReactNode;
  initialNotes?: typeof defaultNotes;
}) {
  const [notes, setNotes] = useState([...initialNotes]);
  const [entries] = useState([...defaultEntries]);

  const handleDeleteNote = useCallback((noteId: string) => {
    deleteNoteFn(noteId);
    setNotes((prev) => prev.filter((n) => n.id !== noteId));
  }, []);

  return (
    <MockStoreContext.Provider
      value={{ entries, notes, deleteNote: handleDeleteNote }}
    >
      {children}
    </MockStoreContext.Provider>
  );
}

function useMockStore() {
  const ctx = useContext(MockStoreContext);
  if (!ctx)
    throw new Error("useMockStore must be used within MockStoreProvider");
  return ctx;
}

vi.mock("@/features/journal/stores/journal-store", () => {
  return {
    useEntries: () => useMockStore().entries,
    useNotes: () => useMockStore().notes,
    useCreateNote: () => createNoteFn,
    useUpdateNote: () => updateNoteFn,
    useDeleteNote: () => useMockStore().deleteNote,
    useJournalStore: {
      getState: () => ({
        entries: defaultEntries,
        notes: defaultNotes,
        createNote: createNoteFn,
        updateNote: updateNoteFn,
        deleteNote: deleteNoteFn,
      }),
      setState: vi.fn(),
    },
  };
});

vi.mock("@/features/countdown-timer/stores/session-history-store", () => ({
  useSessions: () => [{ id: "session-1", sessionType: "Focus" }],
}));

vi.mock("@/components/ui", () => ({
  Badge: ({
    children,
    color,
    size,
  }: {
    children: React.ReactNode;
    color?: string;
    size?: string;
  }) => <span className={`badge-${color} badge-${size}`}>{children}</span>,
  Button: ({
    children,
    size,
    color,
    onClick,
    disabled,
    "aria-label": ariaLabel,
    "aria-pressed": ariaPressed,
  }: {
    children: React.ReactNode;
    size?: string;
    color?: string;
    onClick?: () => void;
    disabled?: boolean;
    "aria-label"?: string;
    "aria-pressed"?: boolean;
  }) => (
    <button
      type="button"
      className={`btn btn-${color} btn-${size}`}
      onClick={onClick}
      disabled={disabled}
      aria-label={ariaLabel}
      aria-pressed={ariaPressed}
    >
      {children}
    </button>
  ),
  Input: ({
    inputSize,
    placeholder,
    value,
    onChange,
    className,
    autoFocus,
  }: {
    inputSize?: string;
    placeholder?: string;
    value?: string;
    onChange?: (e: React.ChangeEvent<HTMLInputElement>) => void;
    className?: string;
    autoFocus?: boolean;
  }) => (
    <input
      type="text"
      className={`input input-${inputSize} ${className || ""}`}
      placeholder={placeholder}
      value={value}
      onChange={onChange}
      autoFocus={autoFocus}
    />
  ),
}));

vi.mock("react-icons/md", () => ({
  MdClose: () => <span>✕</span>,
  MdEdit: () => <span>✎</span>,
}));

afterEach(() => {
  vi.clearAllMocks();
});

describe("Notes component", () => {
  const renderWithMock = (
    ui: React.ReactNode,
    initialNotes: typeof defaultNotes = defaultNotes,
  ) =>
    render(
      <MockStoreProvider initialNotes={initialNotes}>{ui}</MockStoreProvider>,
    );

  it("renders the notes section header with count", () => {
    renderWithMock(<NotesSection selectedDate={new Date(2026, 0, 15)} />);

    expect(screen.getByText("Notes (1)")).toBeInTheDocument();
  });

  it("renders the Add Note button", () => {
    renderWithMock(<NotesSection selectedDate={new Date(2026, 0, 15)} />);

    expect(screen.getByText("+ Add Note")).toBeInTheDocument();
  });

  it("renders existing notes with title and type badge", () => {
    renderWithMock(<NotesSection selectedDate={new Date(2026, 0, 15)} />);

    expect(screen.getByText("Test Note")).toBeInTheDocument();
    expect(screen.getByText("quick")).toBeInTheDocument();
  });

  it("filters notes by type and can show all notes again", async () => {
    const user = userEvent.setup();
    renderWithMock(<NotesSection selectedDate={new Date(2026, 0, 15)} />, [
      defaultNotes[0],
      {
        ...defaultNotes[0],
        id: "note-2",
        title: "Reflection note",
        noteType: "reflection",
        sessionId: "session-1" as unknown as null,
      },
    ]);

    expect(screen.getByText("Test Note")).toBeInTheDocument();
    expect(screen.getByText("Reflection note")).toBeInTheDocument();

    await user.click(
      screen.getByRole("button", { name: /Focus reflections\(/ }),
    );

    expect(screen.getByText("Reflection note")).toBeInTheDocument();
    expect(screen.queryByText("Test Note")).not.toBeInTheDocument();
    expect(screen.getByText("Notes (1)")).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: /Quick notes\(/ }));

    expect(screen.getByText("Test Note")).toBeInTheDocument();
    expect(screen.queryByText("Reflection note")).not.toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: /All notes\(/ }));

    expect(screen.getByText("Test Note")).toBeInTheDocument();
    expect(screen.getByText("Reflection note")).toBeInTheDocument();
  });

  it("shows an empty state when the selected filter has no matches", async () => {
    const user = userEvent.setup();
    renderWithMock(<NotesSection selectedDate={new Date(2026, 0, 15)} />);

    await user.click(
      screen.getByRole("button", { name: /Focus reflections\(/ }),
    );

    expect(
      screen.getByText("No focus reflection notes for this day."),
    ).toBeInTheDocument();
    expect(screen.getByText("Notes (0)")).toBeInTheDocument();
  });

  it("shows newer notes before older notes", () => {
    renderWithMock(<NotesSection selectedDate={new Date(2026, 0, 15)} />, [
      { ...defaultNotes[0], title: "Older note", createdAt: 1000 },
      {
        ...defaultNotes[0],
        id: "note-2",
        title: "Newer note",
        createdAt: 2000,
      },
    ]);

    expect(
      screen
        .getAllByRole("heading", { level: 4 })
        .map((heading) => heading.textContent),
    ).toEqual(["Newer note", "Older note"]);
  });

  it("renders edit and delete buttons for each note", () => {
    renderWithMock(<NotesSection selectedDate={new Date(2026, 0, 15)} />);

    expect(screen.getByLabelText("Edit note")).toBeInTheDocument();
    expect(screen.getByLabelText("Delete note")).toBeInTheDocument();
  });

  it("opens the create note form when Add Note is clicked", async () => {
    const user = userEvent.setup();
    renderWithMock(<NotesSection selectedDate={new Date(2026, 0, 15)} />);

    await user.click(screen.getByText("+ Add Note"));
    expect(screen.getByPlaceholderText("Note title...")).toBeInTheDocument();
  });

  it("shows empty state when there are no notes", async () => {
    const user = userEvent.setup();
    renderWithMock(<NotesSection selectedDate={new Date(2026, 0, 15)} />);
    const deleteButton = screen.getByLabelText("Delete note");
    await user.click(deleteButton);

    expect(screen.getByText(/No notes yet/i)).toBeInTheDocument();
  });

  it("returns null when no entry exists for the date", () => {
    const { container } = renderWithMock(
      <NotesSection selectedDate={new Date(2026, 0, 14)} />,
    );

    expect(container.firstChild).toBeNull();
  });

  it("removes the note from the DOM immediately when deleted", async () => {
    const user = userEvent.setup();
    renderWithMock(<NotesSection selectedDate={new Date(2026, 0, 15)} />);

    expect(screen.getByText("Test Note")).toBeInTheDocument();
    expect(screen.getByText("Notes (1)")).toBeInTheDocument();

    const deleteButton = screen.getByLabelText("Delete note");
    await user.click(deleteButton);

    expect(screen.queryByText("Test Note")).not.toBeInTheDocument();
    expect(screen.queryByText("Notes (1)")).not.toBeInTheDocument();
  });

  it("renders an attached image on a note", () => {
    renderWithMock(<NotesSection selectedDate={new Date(2026, 0, 15)} />, [
      {
        ...defaultNotes[0],
        imageUrls: ["data:image/png;base64,iVBORw0KGgo"],
      } as (typeof defaultNotes)[number],
    ]);

    const image = screen.getByAltText("Attached note image");
    expect(image).toBeInTheDocument();
    expect(image).toHaveAttribute("src", "data:image/png;base64,iVBORw0KGgo");
  });

  it("renders edit mode with image previews and remove buttons", () => {
    renderWithMock(<NotesSection selectedDate={new Date(2026, 0, 15)} />, [
      {
        ...defaultNotes[0],
        imageUrls: ["data:image/png;base64,iVBORw0KGgo"],
      } as (typeof defaultNotes)[number],
    ]);

    fireEvent.click(screen.getByLabelText("Edit note"));

    const image = screen.getByAltText("Attached note image");
    expect(image).toBeInTheDocument();
    expect(screen.getByText("Remove")).toBeInTheDocument();
    expect(screen.getByText("Attach image")).toBeInTheDocument();
  });

  it("removes an image in edit mode", () => {
    renderWithMock(<NotesSection selectedDate={new Date(2026, 0, 15)} />, [
      {
        ...defaultNotes[0],
        imageUrls: ["data:image/png;base64,iVBORw0KGgo"],
      } as (typeof defaultNotes)[number],
    ]);

    fireEvent.click(screen.getByLabelText("Edit note"));

    expect(screen.getByAltText("Attached note image")).toBeInTheDocument();

    fireEvent.click(screen.getByText("Remove"));

    expect(
      screen.queryByAltText("Attached note image"),
    ).not.toBeInTheDocument();
  });

  it("shows the image picker in the create note form", () => {
    renderWithMock(<NotesSection selectedDate={new Date(2026, 0, 15)} />);

    fireEvent.click(screen.getByText("+ Add Note"));

    expect(screen.getByText("Attach image")).toBeInTheDocument();
    const input = document.getElementById(
      "new-image-input",
    ) as HTMLInputElement | null;
    expect(input).toBeInTheDocument();
    expect(input).toHaveAttribute("multiple", "");
  });

  it("renders old notes without imageUrls field without crashing", () => {
    const oldNote = {
      ...defaultNotes[0],
    } as Record<string, unknown>;
    delete oldNote.imageUrls;

    renderWithMock(<NotesSection selectedDate={new Date(2026, 0, 15)} />, [
      oldNote as (typeof defaultNotes)[number],
    ]);

    expect(screen.getByText("Test Note")).toBeInTheDocument();
    expect(
      screen.queryByAltText("Attached note image"),
    ).not.toBeInTheDocument();

    fireEvent.click(screen.getByLabelText("Edit note"));

    expect(screen.getByText("Attach image")).toBeInTheDocument();
  });
});
