import { render, screen } from "@testing-library/react";
import ThoughtCard from "@/features/brain-dump/components/ThoughtCard";
import type { BrainDumpThought } from "@/features/brain-dump/types/brain-dump";

const baseTime = Date.now();

const makeThought = (overrides: Partial<BrainDumpThought> = {}) =>
  ({
    id: "thought-1",
    content: "Call the dentist",
    createdAt: baseTime,
    updatedAt: baseTime,
    lastMutationId: "create-1",
    userId: null,
    ...overrides,
  }) as BrainDumpThought;

const cardProps = (
  thought: BrainDumpThought = makeThought(),
  draft?: { content: string; error: string | null; notice: string | null },
) => ({
  thoughtId: thought.id,
  thought,
  draft,
  onEdit: vi.fn(),
  onDraftChange: () => {},
  onBlur: () => {},
  onDelete: () => {},
  onSaveAsNew: () => {},
  onDiscard: () => {},
});

describe("ThoughtCard timestamps", () => {
  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  it("shows the created time as relative text with an exact hover value when a thought was never edited", () => {
    render(<ThoughtCard {...cardProps()} />);

    const created = screen.getByText("just now");
    expect(created.tagName).toBe("TIME");
    expect(created).toHaveAttribute("datetime");
    expect(created).toHaveAttribute("title");

    expect(screen.queryByText(/Edited/)).toBeNull();
  });

  it("shows an Edited badge with the edited relative time when updatedAt is newer than createdAt", () => {
    const editedAt = baseTime - 2 * 60 * 1000;
    render(
      <ThoughtCard
        {...cardProps(
          makeThought({
            createdAt: baseTime - 10 * 60 * 1000,
            updatedAt: editedAt,
          }),
        )}
      />,
    );

    expect(screen.getByText("10m ago")).toBeInTheDocument();
    expect(screen.getByText(/Edited/)).toBeInTheDocument();

    const edited = screen.getByText("2m ago");
    expect(edited.tagName).toBe("TIME");
    expect(edited).toHaveAttribute("datetime");

    const badge = screen.getByText(/Edited/);
    expect(badge.closest("[title]")).not.toBeNull();
  });

  it("does not show an Edited badge when updatedAt equals createdAt", () => {
    render(
      <ThoughtCard
        {...cardProps(
          makeThought({
            createdAt: baseTime - 5 * 60 * 1000,
            updatedAt: baseTime - 5 * 60 * 1000,
          }),
        )}
      />,
    );

    expect(screen.getByText("5m ago")).toBeInTheDocument();
    expect(screen.queryByText(/Edited/)).toBeNull();
  });

  it("ages the Edited badge relative time as time passes", () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-12-04T12:00:00Z"));
    const updatedAt = Date.now() - 2 * 60 * 1000;
    const { rerender } = render(
      <ThoughtCard
        {...cardProps(
          makeThought({
            createdAt: Date.now() - 10 * 60 * 1000,
            updatedAt,
          }),
        )}
      />,
    );

    expect(screen.getByText(/Edited/)).toHaveTextContent("Edited 2m ago");

    vi.advanceTimersByTime(2 * 60 * 1000);
    rerender(
      <ThoughtCard
        {...cardProps(
          makeThought({
            createdAt: Date.now() - 10 * 60 * 1000,
            updatedAt,
          }),
        )}
      />,
    );

    expect(screen.getByText(/Edited/)).toHaveTextContent("Edited 4m ago");
  });

  it("shows the created time, not the edited time, in the editor header while editing", () => {
    const thought = makeThought({
      createdAt: baseTime - 5 * 60 * 1000,
      updatedAt: baseTime - 1 * 60 * 1000,
    });
    render(
      <ThoughtCard
        {...cardProps(thought, {
          content: "edited draft",
          error: null,
          notice: null,
        })}
      />,
    );

    expect(screen.getByText("5m ago")).toBeInTheDocument();
    expect(screen.queryByText(/Edited/)).toBeNull();
  });
});
