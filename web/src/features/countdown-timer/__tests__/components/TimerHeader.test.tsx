import { render, screen } from "@testing-library/react";
import TimerHeader from "@/features/countdown-timer/components/TimerHeader/Index";
import { useSessionStore } from "@/features/countdown-timer/stores/session-store";

describe("TimerHeader", () => {
  it("shows only the Stopwatch label without a session switcher", () => {
    useSessionStore.setState({ timerMode: "stopwatch" });

    render(<TimerHeader />);

    expect(screen.getByRole("heading", { name: "Stopwatch" })).toBeVisible();
    expect(screen.queryByRole("button")).not.toBeInTheDocument();
    expect(screen.queryByText("Pomodoro mode")).not.toBeInTheDocument();
  });
});
