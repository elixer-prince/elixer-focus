import { afterEach, describe, expect, it, vi } from "vitest";

import { fireEvent, render, screen } from "@testing-library/react";

import type { CompletedSession } from "@/features/countdown-timer/types/completed-session";
import SessionReflection from "@/features/journal/components/SessionReflection/Index";
import toast from "react-hot-toast";

const mockSession: CompletedSession = {
  id: "session-1",
  sessionType: "Focus",
  durationInSeconds: 1500,
  completedAt: Date.now(),
};

const mocks = vi.hoisted(() => ({
  reflection: "",
  trackedIntervals: [] as Array<{
    id: string;
    kind: "idle" | "overrun";
    startedAt: number;
    endedAt: number | null;
    sessionId: string | null;
    userId: string | null;
    createdAt: number;
    updatedAt: number;
  }>,
  broadcastReflectionDraft: vi.fn(),
  requestReflectionResolution: vi.fn(),
}));

vi.mock("@/features/countdown-timer/stores/session-history-store", () => ({
  useReflectionDraft: () => mocks.reflection,
  useTrackedIntervals: () => mocks.trackedIntervals,
}));

vi.mock("@/features/countdown-timer/services/timer-coordinator", () => ({
  broadcastReflectionDraft: mocks.broadcastReflectionDraft,
  requestReflectionResolution: mocks.requestReflectionResolution,
}));

vi.mock("@/features/journal/stores/journal-store", () => {
  const entries: Array<{
    id: string;
    date: string;
    userId: string | null;
    content: string;
    createdAt: number;
    updatedAt: number;
  }> = [];
  const createNote = vi.fn();
  const saveEntry = vi.fn((date, content) => ({
    id: "entry-1",
    date,
    userId: null,
    content,
    createdAt: Date.now(),
    updatedAt: Date.now(),
  }));
  return {
    useEntries: () => entries,
    useCreateNote: () => createNote,
    useJournalStore: {
      getState: () => ({ entries, createNote, saveEntry }),
      setState: vi.fn(),
    },
  };
});

vi.mock("@/components/ui", () => ({
  Button: ({
    children,
    size,
    color,
    onClick,
    disabled,
  }: {
    children: React.ReactNode;
    size?: string;
    color?: string;
    onClick?: () => void;
    disabled?: boolean;
  }) => (
    <button
      type="button"
      className={`btn btn-${color} btn-${size}`}
      onClick={onClick}
      disabled={disabled}
    >
      {children}
    </button>
  ),
}));

vi.mock("react-hot-toast", () => ({
  default: {
    success: vi.fn(),
  },
}));

vi.mock("react-icons/md", () => ({
  MdClose: () => <span>✕</span>,
}));

const fakeImageDataUrl = "data:image/png;base64,iVBORw0KGgo";
vi.stubGlobal(
  "FileReader",
  vi.fn(
    class {
      onload: ((ev: unknown) => void) | null = null;
      result: string | null = null;
      readAsDataURL = vi.fn(() => {
        this.result = fakeImageDataUrl;
        if (this.onload) this.onload(null);
      });
    },
  ),
);

afterEach(() => {
  vi.clearAllMocks();
  mocks.reflection = "";
  mocks.trackedIntervals = [];
});

describe("SessionReflection component", () => {
  it("renders the modal title when open", () => {
    render(
      <SessionReflection
        session={mockSession}
        isOpen={true}
        onClose={vi.fn()}
      />,
    );

    expect(screen.getByText("Session Reflection")).toBeInTheDocument();
  });

  it("shows the session type in the description", () => {
    render(
      <SessionReflection
        session={mockSession}
        isOpen={true}
        onClose={vi.fn()}
      />,
    );

    expect(screen.getByText("Focus")).toBeInTheDocument();
  });

  it("renders the reflection textarea", () => {
    render(
      <SessionReflection
        session={mockSession}
        isOpen={true}
        onClose={vi.fn()}
      />,
    );

    expect(
      screen.getByPlaceholderText("What did you accomplish? How do you feel?"),
    ).toBeInTheDocument();
  });

  it("renders Skip and Save Reflection buttons", () => {
    render(
      <SessionReflection
        session={mockSession}
        isOpen={true}
        onClose={vi.fn()}
      />,
    );

    expect(screen.getByText("Skip")).toBeInTheDocument();
    expect(screen.getByText("Save Reflection")).toBeInTheDocument();
  });

  it("shows a success toast after saving a reflection", () => {
    render(
      <SessionReflection
        session={mockSession}
        isOpen={true}
        onClose={vi.fn()}
      />,
    );

    fireEvent.change(
      screen.getByPlaceholderText("What did you accomplish? How do you feel?"),
      { target: { value: "Finished my important task." } },
    );
    fireEvent.click(screen.getByText("Save Reflection"));

    expect(toast.success).toHaveBeenCalledWith("Reflection saved to journal");
    expect(mocks.broadcastReflectionDraft).toHaveBeenCalledWith(
      "Finished my important task.",
    );
    expect(mocks.requestReflectionResolution).toHaveBeenCalledWith(
      mockSession.id,
      "Finished my important task.",
      true,
      null,
      [],
      null,
    );
  });

  it("does not show a success toast when the reflection is skipped", () => {
    render(
      <SessionReflection
        session={mockSession}
        isOpen={true}
        onClose={vi.fn()}
      />,
    );

    fireEvent.click(screen.getByText("Skip"));

    expect(toast.success).not.toHaveBeenCalled();
    expect(mocks.requestReflectionResolution).toHaveBeenCalledWith(
      mockSession.id,
      "",
      false,
      null,
      [],
      null,
    );
  });

  it("keeps the reflection draft when the backdrop is clicked", () => {
    render(
      <SessionReflection
        session={mockSession}
        isOpen={true}
        onClose={vi.fn()}
      />,
    );

    const textarea = screen.getByLabelText("Session reflection");
    fireEvent.change(textarea, { target: { value: "Draft reflection" } });
    fireEvent.click(document.getElementById("session-reflection-modal")!);

    expect(textarea).toHaveValue("Draft reflection");
    expect(mocks.requestReflectionResolution).not.toHaveBeenCalled();
  });

  it("attaches an image preview and enables Save with image only", () => {
    render(
      <SessionReflection
        session={mockSession}
        isOpen={true}
        onClose={vi.fn()}
      />,
    );

    const imageInput = document.getElementById(
      "reflection-image-input",
    ) as HTMLInputElement | null;
    expect(imageInput).toBeInTheDocument();
    expect(imageInput).toHaveAttribute("accept", "image/*");

    expect(screen.queryByAltText("Attached image")).toBeNull();
    expect(screen.getByText("Save Reflection")).toBeDisabled();

    fireEvent.change(imageInput!, {
      target: { files: [new File([], "image.png", { type: "image/png" })] },
    });

    expect(screen.getByAltText("Attached image")).toBeInTheDocument();
    expect(screen.getByText("Save Reflection")).not.toBeDisabled();
  });

  it("clears attached images and mood when a new session opens", () => {
    const { rerender } = render(
      <SessionReflection
        session={mockSession}
        isOpen={true}
        onClose={vi.fn()}
      />,
    );

    const imageInput = document.getElementById(
      "reflection-image-input",
    ) as HTMLInputElement | null;
    fireEvent.change(imageInput!, {
      target: { files: [new File([], "image.png", { type: "image/png" })] },
    });
    fireEvent.click(screen.getByLabelText("Mood 🔥"));

    expect(screen.getByAltText("Attached image")).toBeInTheDocument();

    rerender(
      <SessionReflection
        session={{ ...mockSession, id: "session-2" }}
        isOpen={true}
        onClose={vi.fn()}
      />,
    );

    expect(screen.queryByAltText("Attached image")).toBeNull();
    expect(screen.getByLabelText("Mood 🔥")).not.toHaveClass("bg-primary/20");
  });

  it("clicking the attach button opens the file input", () => {
    render(
      <SessionReflection
        session={mockSession}
        isOpen={true}
        onClose={vi.fn()}
      />,
    );

    const imageInput = document.getElementById(
      "reflection-image-input",
    ) as HTMLInputElement | null;
    const clickSpy = vi.spyOn(imageInput!, "click");

    fireEvent.click(screen.getByText("Attach image"));

    expect(clickSpy).toHaveBeenCalled();
    clickSpy.mockRestore();
  });

  it("passes the attached image data URL when saving", () => {
    render(
      <SessionReflection
        session={mockSession}
        isOpen={true}
        onClose={vi.fn()}
      />,
    );

    const imageInput = document.getElementById(
      "reflection-image-input",
    ) as HTMLInputElement | null;
    fireEvent.change(imageInput!, {
      target: { files: [new File([], "image.png", { type: "image/png" })] },
    });

    fireEvent.click(screen.getByText("Save Reflection"));

    expect(toast.success).toHaveBeenCalledWith("Reflection saved to journal");
    expect(mocks.requestReflectionResolution).toHaveBeenCalledWith(
      mockSession.id,
      "",
      true,
      null,
      [fakeImageDataUrl],
      null,
    );
  });

  it("removes an attached image", () => {
    render(
      <SessionReflection
        session={mockSession}
        isOpen={true}
        onClose={vi.fn()}
      />,
    );

    const imageInput = document.getElementById(
      "reflection-image-input",
    ) as HTMLInputElement | null;
    fireEvent.change(imageInput!, {
      target: { files: [new File([], "image.png", { type: "image/png" })] },
    });

    expect(screen.getByAltText("Attached image")).toBeInTheDocument();

    fireEvent.click(screen.getByText("Remove"));

    expect(screen.queryByAltText("Attached image")).toBeNull();
    expect(screen.getByText("Save Reflection")).toBeDisabled();
  });

  it("labels enabled attribution as overrun for the session type", () => {
    mocks.trackedIntervals = [
      {
        id: "overrun-1",
        kind: "overrun",
        startedAt: mockSession.completedAt,
        endedAt: null,
        sessionId: mockSession.id,
        userId: null,
        createdAt: mockSession.completedAt,
        updatedAt: mockSession.completedAt,
      },
    ];

    render(
      <SessionReflection
        session={mockSession}
        isOpen={true}
        onClose={vi.fn()}
      />,
    );

    expect(screen.getByText("Overrun for Focus")).toBeInTheDocument();
    expect(screen.queryByText("This time is counted as idle.")).toBeNull();
  });

  it("labels disabled attribution as idle time since session end", () => {
    mocks.trackedIntervals = [
      {
        id: "idle-1",
        kind: "idle",
        startedAt: mockSession.completedAt,
        endedAt: null,
        sessionId: null,
        userId: null,
        createdAt: mockSession.completedAt,
        updatedAt: mockSession.completedAt,
      },
    ];

    render(
      <SessionReflection
        session={mockSession}
        isOpen={true}
        onClose={vi.fn()}
      />,
    );

    expect(screen.getByText("Time since session end")).toBeInTheDocument();
    expect(
      screen.getByText("This time is counted as idle."),
    ).toBeInTheDocument();
  });

  it("disables Save Reflection button when reflection is empty", () => {
    render(
      <SessionReflection
        session={mockSession}
        isOpen={true}
        onClose={vi.fn()}
      />,
    );

    expect(screen.getByText("Save Reflection")).toBeDisabled();
  });

  it("renders the reflection textarea with placeholder", () => {
    render(
      <SessionReflection
        session={mockSession}
        isOpen={true}
        onClose={vi.fn()}
      />,
    );

    const textarea = screen.getByPlaceholderText(
      "What did you accomplish? How do you feel?",
    );
    expect(textarea).toBeInTheDocument();
    expect(textarea).toHaveAttribute("rows", "4");
  });

  it("renders the modal dialog", () => {
    render(
      <SessionReflection
        session={mockSession}
        isOpen={true}
        onClose={vi.fn()}
      />,
    );

    const dialog = document.getElementById("session-reflection-modal");
    expect(dialog).toBeInTheDocument();
  });

  it("returns null when not open", () => {
    const { container } = render(
      <SessionReflection
        session={mockSession}
        isOpen={false}
        onClose={vi.fn()}
      />,
    );

    expect(container.firstChild).toBeNull();
  });

  it("returns null when session is null", () => {
    const { container } = render(
      <SessionReflection session={null} isOpen={true} onClose={vi.fn()} />,
    );

    expect(container.firstChild).toBeNull();
  });
});
