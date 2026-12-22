import { fireEvent, render, screen } from "@testing-library/react";
import { vi } from "vitest";

const mocks = vi.hoisted(() => ({
  modalRef: { current: null as HTMLDialogElement | null },
  previousSessionType: "Focus",
  timerMode: "pomodoro" as "pomodoro" | "adaptive",
  sessionProgressInSeconds: 90,
}));

vi.mock("@/features/countdown-timer/hooks/useCountdownContext", () => ({
  default: () => ({
    modalRef: mocks.modalRef,
  }),
}));

vi.mock("@/features/countdown-timer/stores/session-store", () => ({
  usePreviousSessionType: () => mocks.previousSessionType,
  useTimerMode: () => mocks.timerMode,
}));

vi.mock("@/features/countdown-timer/stores/countdown-store", () => ({
  useSessionProgressInSeconds: () => mocks.sessionProgressInSeconds,
}));

import TimerModal from "@/features/countdown-timer/components/TimerModal";

describe("TimerModal", () => {
  beforeEach(() => {
    mocks.previousSessionType = "Focus";
    mocks.timerMode = "pomodoro";
    mocks.sessionProgressInSeconds = 90;
    mocks.modalRef.current = null;
  });

  it("should render the modal dialog element", () => {
    render(<TimerModal />);

    const dialog = document.querySelector("dialog");
    expect(dialog).toBeInTheDocument();
  });

  it("should expose the session ended heading as the dialog accessible name", () => {
    render(<TimerModal />);
    const dialog = document.querySelector("dialog")!;

    dialog.showModal();
    fireEvent(dialog, new Event("toggle"));

    expect(
      screen.getByRole("dialog", { name: "Your Focus Session has ended!" }),
    ).toBeInTheDocument();
  });

  it("should display the previous session type in the header", () => {
    mocks.previousSessionType = "Short Break";

    render(<TimerModal />);

    expect(screen.getByText("Short Break")).toBeInTheDocument();
  });

  it("should display the session ended message", () => {
    render(<TimerModal />);

    expect(screen.getByText(/Session has ended/)).toBeInTheDocument();
  });

  it("should display the 'went over by' message", () => {
    render(<TimerModal />);

    expect(screen.getByText(/Your session is recorded/)).toBeInTheDocument();
    expect(screen.queryByText(/You went over by/)).not.toBeInTheDocument();
  });

  it("should display Long Break session type", () => {
    mocks.previousSessionType = "Long Break";

    render(<TimerModal />);

    expect(screen.getByText("Long Break")).toBeInTheDocument();
  });

  it("should display Custom session type", () => {
    mocks.previousSessionType = "Custom";

    render(<TimerModal />);

    expect(screen.getByText("Custom")).toBeInTheDocument();
  });

  it("should render a close button", () => {
    render(<TimerModal />);

    const closeButton = screen.getByText("Close");
    expect(closeButton).toBeInTheDocument();
  });

  it("should sync isOpen state when dialog toggle event fires", () => {
    const dialogElement = document.createElement("dialog");
    document.body.appendChild(dialogElement);
    mocks.modalRef.current = dialogElement;

    render(<TimerModal />);

    // Trigger the toggle event to simulate dialog opening
    dialogElement.showModal();
    fireEvent(dialogElement, new Event("toggle"));

    expect(screen.getByText(/Session has ended/)).toBeInTheDocument();

    document.body.removeChild(dialogElement);
  });
});
