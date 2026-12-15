import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import DistractionReasonEditor from "@/features/countdown-timer/components/DistractionReasonEditor";
import { dispatchTimerCommandWithResult } from "@/features/countdown-timer/services/timer-coordinator";
import type { DistractionLog } from "@/features/countdown-timer/types/distraction-log";
import { vi } from "vitest";

vi.mock("@/features/countdown-timer/services/timer-coordinator", () => ({
  dispatchTimerCommandWithResult: vi.fn(),
}));

describe("DistractionReasonEditor", () => {
  beforeEach(() => {
    vi.mocked(dispatchTimerCommandWithResult).mockReset();
    vi.mocked(dispatchTimerCommandWithResult).mockResolvedValue(undefined);
  });

  it("saves several labelled reasons with their own notes", async () => {
    render(<DistractionReasonEditor intervalId="idle-1" logs={[]} />);

    fireEvent.click(screen.getByRole("checkbox", { name: "Phone or social" }));
    fireEvent.click(screen.getByRole("checkbox", { name: "Low energy" }));
    fireEvent.change(
      screen.getByRole("textbox", {
        name: "Optional note for Phone or social",
      }),
      { target: { value: "A quick check" } },
    );
    fireEvent.change(
      screen.getByRole("textbox", { name: "Optional note for Low energy" }),
      { target: { value: "Needed a pause" } },
    );
    const saveButton = screen.getByRole("button", {
      name: "Save Selected Reasons",
    });
    expect(saveButton).toHaveAttribute("type", "submit");
    expect(saveButton).not.toBeDisabled();
    fireEvent.submit(
      screen.getByRole("form", { name: "Add distraction reasons" }),
    );

    await waitFor(() =>
      expect(dispatchTimerCommandWithResult).toHaveBeenCalledWith({
        type: "save-distraction-logs",
        intervalId: "idle-1",
        reasons: [
          { reasonCode: "phone-social", note: "A quick check" },
          { reasonCode: "low-energy", note: "Needed a pause" },
        ],
      }),
    );
    expect(
      screen.getByRole("checkbox", { name: "Phone or social" }),
    ).not.toBeChecked();
  });

  it("retains selected reasons and notes when the local write fails", async () => {
    vi.mocked(dispatchTimerCommandWithResult).mockRejectedValueOnce(
      new Error("Storage full"),
    );
    render(<DistractionReasonEditor intervalId="idle-1" logs={[]} />);

    fireEvent.click(screen.getByRole("checkbox", { name: "Web browsing" }));
    const note = screen.getByRole("textbox", {
      name: "Optional note for Web browsing",
    });
    fireEvent.change(note, { target: { value: "Keep this draft" } });
    fireEvent.submit(
      screen.getByRole("form", { name: "Add distraction reasons" }),
    );

    await waitFor(() =>
      expect(dispatchTimerCommandWithResult).toHaveBeenCalledTimes(1),
    );
    expect(
      screen.getByRole("checkbox", { name: "Web browsing" }),
    ).toBeChecked();
    expect(note).toHaveValue("Keep this draft");
  });

  it("edits one existing reason without changing its linked interval", async () => {
    const log: DistractionLog = {
      id: "log-1",
      intervalId: "idle-1",
      reasonCode: "phone-social",
      note: "Old note",
      userId: null,
      createdAt: 1,
      updatedAt: 1,
    };
    render(<DistractionReasonEditor intervalId="idle-1" logs={[log]} />);

    fireEvent.change(screen.getByRole("textbox", { name: "Optional note" }), {
      target: { value: "Updated note" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Save Changes" }));

    await waitFor(() =>
      expect(dispatchTimerCommandWithResult).toHaveBeenCalledWith({
        type: "edit-distraction-log",
        logId: "log-1",
        changes: { reasonCode: "phone-social", note: "Updated note" },
      }),
    );
  });
});
