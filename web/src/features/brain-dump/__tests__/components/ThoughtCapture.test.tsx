import { render, screen, fireEvent, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import ThoughtCapture from "@/features/brain-dump/components/ThoughtCapture";
import {
  setBrainDumpState,
  useBrainDumpStore,
  setBrainDumpCaptureDraft,
} from "@/features/brain-dump/stores/brain-dump-store";

const STORAGE_KEY = "brain-dump-storage";

const defaultOnAdd = vi.fn().mockResolvedValue(true);
const defaultOnAdded = vi.fn();

const CAPTURE_LABEL = "What\u2019s on your mind?";

beforeEach(() => {
  localStorage.clear();
  setBrainDumpState({
    thoughts: [],
    readStatus: "ready",
    readError: null,
    crossTabSupported: false,
    captureDraft: "",
  });
  defaultOnAdd.mockClear();
  defaultOnAdded.mockClear();
});

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

describe("ThoughtCapture", () => {
  it("renders the capture textarea with label and placeholder", () => {
    render(
      <ThoughtCapture
        canSave={true}
        onAdd={defaultOnAdd}
        onAdded={defaultOnAdded}
      />,
    );

    expect(
      screen.getByRole("textbox", { name: CAPTURE_LABEL }),
    ).toBeInTheDocument();
    expect(
      screen.getByPlaceholderText("Write it down\u2026"),
    ).toBeInTheDocument();
    expect(
      screen.getByText(
        "Enter adds a line break. Your thought stays separate from tasks and journal entries.",
      ),
    ).toBeInTheDocument();
  });

  it("shows the persisted draft on initial render", () => {
    setBrainDumpCaptureDraft("Persisted draft");

    render(
      <ThoughtCapture
        canSave={true}
        onAdd={defaultOnAdd}
        onAdded={defaultOnAdded}
      />,
    );

    const capture = screen.getByRole("textbox", { name: CAPTURE_LABEL });
    expect(capture).toHaveValue("Persisted draft");
  });

  it("updates the store draft as the user types", async () => {
    render(
      <ThoughtCapture
        canSave={true}
        onAdd={defaultOnAdd}
        onAdded={defaultOnAdded}
      />,
    );

    const capture = screen.getByRole("textbox", { name: CAPTURE_LABEL });
    await userEvent.type(capture, "New draft text");

    expect(capture).toHaveValue("New draft text");
    expect(useBrainDumpStore.getState().captureDraft).toBe("New draft text");

    const stored = JSON.parse(localStorage.getItem(STORAGE_KEY)!);
    expect(stored.state.captureDraft).toBe("New draft text");
  });

  it("saves the thought and clears the draft on successful submit", async () => {
    render(
      <ThoughtCapture
        canSave={true}
        onAdd={defaultOnAdd}
        onAdded={defaultOnAdded}
      />,
    );

    const capture = screen.getByRole("textbox", { name: CAPTURE_LABEL });
    await userEvent.type(capture, "Thought to save");
    fireEvent.click(screen.getByRole("button", { name: "Add" }));

    await waitFor(() => {
      expect(defaultOnAdd).toHaveBeenCalledWith("Thought to save");
      expect(defaultOnAdded).toHaveBeenCalled();
    });

    expect(capture).toHaveValue("");
    expect(useBrainDumpStore.getState().captureDraft).toBe("");
  });

  it("keeps the draft in textarea and store when save fails", async () => {
    defaultOnAdd.mockResolvedValueOnce(false);

    render(
      <ThoughtCapture
        canSave={true}
        onAdd={defaultOnAdd}
        onAdded={defaultOnAdded}
      />,
    );

    const capture = screen.getByRole("textbox", { name: CAPTURE_LABEL });
    await userEvent.type(capture, "Failed save draft");
    fireEvent.click(screen.getByRole("button", { name: "Add" }));

    await waitFor(() => {
      expect(defaultOnAdd).toHaveBeenCalledWith("Failed save draft");
    });

    expect(capture).toHaveValue("Failed save draft");
    expect(useBrainDumpStore.getState().captureDraft).toBe("Failed save draft");
    expect(defaultOnAdded).not.toHaveBeenCalled();
  });

  it("disables the Add button when canSave is false", () => {
    render(
      <ThoughtCapture
        canSave={false}
        onAdd={defaultOnAdd}
        onAdded={defaultOnAdded}
      />,
    );

    expect(screen.getByRole("button", { name: "Add" })).toBeDisabled();
  });

  it("shows error when submitting empty content", async () => {
    render(
      <ThoughtCapture
        canSave={true}
        onAdd={defaultOnAdd}
        onAdded={defaultOnAdded}
      />,
    );

    fireEvent.click(screen.getByRole("button", { name: "Add" }));

    expect(
      screen.getByText("Add a thought before saving."),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("textbox", { name: CAPTURE_LABEL }),
    ).toHaveAttribute("aria-invalid", "true");
    expect(defaultOnAdd).not.toHaveBeenCalled();
  });

  it("clears error when user starts typing again", async () => {
    render(
      <ThoughtCapture
        canSave={true}
        onAdd={defaultOnAdd}
        onAdded={defaultOnAdded}
      />,
    );

    fireEvent.click(screen.getByRole("button", { name: "Add" }));
    expect(
      screen.getByText("Add a thought before saving."),
    ).toBeInTheDocument();

    const capture = screen.getByRole("textbox", { name: CAPTURE_LABEL });
    await userEvent.type(capture, "New text");

    expect(
      screen.queryByText("Add a thought before saving."),
    ).not.toBeInTheDocument();
    expect(capture).not.toHaveAttribute("aria-invalid", "true");
  });

  it("refocuses the textarea after successful save", async () => {
    render(
      <ThoughtCapture
        canSave={true}
        onAdd={defaultOnAdd}
        onAdded={defaultOnAdded}
      />,
    );

    const capture = screen.getByRole("textbox", { name: CAPTURE_LABEL });
    await userEvent.type(capture, "Save me");
    fireEvent.click(screen.getByRole("button", { name: "Add" }));

    await waitFor(() => {
      expect(capture).toHaveFocus();
    });
  });

  it("shows loading state while saving", async () => {
    let resolveAdd: (value: boolean) => void;
    const pendingAdd = new Promise<boolean>((resolve) => {
      resolveAdd = resolve;
    });
    defaultOnAdd.mockReturnValueOnce(pendingAdd);

    render(
      <ThoughtCapture
        canSave={true}
        onAdd={defaultOnAdd}
        onAdded={defaultOnAdded}
      />,
    );

    const capture = screen.getByRole("textbox", { name: CAPTURE_LABEL });
    await userEvent.type(capture, "Saving...");
    fireEvent.click(screen.getByRole("button", { name: "Add" }));

    expect(screen.getByRole("button", { name: "Add" })).toBeDisabled();

    resolveAdd!(true);
    await waitFor(() => {
      expect(defaultOnAdded).toHaveBeenCalled();
    });
  });

  it("preserves internal whitespace and line breaks in the draft", async () => {
    render(
      <ThoughtCapture
        canSave={true}
        onAdd={defaultOnAdd}
        onAdded={defaultOnAdded}
      />,
    );

    const capture = screen.getByRole("textbox", { name: CAPTURE_LABEL });
    await userEvent.type(capture, "Line 1\n\nLine 3");
    await userEvent.keyboard("[Enter]");
    await userEvent.type(capture, "Line 4");

    expect(capture).toHaveValue("Line 1\n\nLine 3\nLine 4");
    expect(useBrainDumpStore.getState().captureDraft).toBe(
      "Line 1\n\nLine 3\nLine 4",
    );
  });

  it("does not call onAdd when content is only whitespace", async () => {
    render(
      <ThoughtCapture
        canSave={true}
        onAdd={defaultOnAdd}
        onAdded={defaultOnAdded}
      />,
    );

    const capture = screen.getByRole("textbox", { name: CAPTURE_LABEL });
    await userEvent.type(capture, "   \n\t  ");
    fireEvent.click(screen.getByRole("button", { name: "Add" }));

    expect(defaultOnAdd).not.toHaveBeenCalled();
    expect(
      screen.getByText("Add a thought before saving."),
    ).toBeInTheDocument();
  });
});
