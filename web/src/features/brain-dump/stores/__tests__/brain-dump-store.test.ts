import {
  setBrainDumpCaptureDraft,
  setBrainDumpState,
  useBrainDumpStore,
} from "@/features/brain-dump/stores/brain-dump-store";
import type { BrainDumpThought } from "@/features/brain-dump/types/brain-dump";

const STORAGE_KEY = "brain-dump-storage";

const makeThought = (overrides: Partial<BrainDumpThought> = {}) =>
  ({
    id: "thought-1",
    content: "Call the dentist",
    createdAt: 100,
    updatedAt: 100,
    lastMutationId: "create-1",
    userId: null,
    ...overrides,
  }) as BrainDumpThought;

beforeEach(() => {
  localStorage.clear();
  setBrainDumpState({
    thoughts: [],
    readStatus: "ready",
    readError: null,
    crossTabSupported: false,
    captureDraft: "",
  });
});

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

describe("brain dump store capture draft", () => {
  it("initializes captureDraft as empty string", () => {
    expect(useBrainDumpStore.getState().captureDraft).toBe("");
  });

  it("updates captureDraft via setter and persists to localStorage", () => {
    setBrainDumpCaptureDraft("My draft thought");

    expect(useBrainDumpStore.getState().captureDraft).toBe("My draft thought");

    const stored = JSON.parse(localStorage.getItem(STORAGE_KEY)!);
    expect(stored.state.captureDraft).toBe("My draft thought");
    expect(stored.version).toBe(1);
  });

  it("getState returns current captureDraft value after setter", () => {
    setBrainDumpState({ captureDraft: "Selected draft" });

    expect(useBrainDumpStore.getState().captureDraft).toBe("Selected draft");
  });

  it("clears captureDraft when set to empty string", () => {
    setBrainDumpCaptureDraft("Some draft");
    setBrainDumpCaptureDraft("");

    expect(useBrainDumpStore.getState().captureDraft).toBe("");

    const stored = JSON.parse(localStorage.getItem(STORAGE_KEY)!);
    expect(stored.state.captureDraft).toBe("");
  });

  it("persists captureDraft alongside thoughts when using setBrainDumpCaptureDraft", () => {
    const thought = makeThought({ id: "t1", content: "Saved thought" });
    setBrainDumpState({ thoughts: [thought] });
    setBrainDumpCaptureDraft("Current draft");

    const stored = JSON.parse(localStorage.getItem(STORAGE_KEY)!);
    expect(stored.state.thoughts).toHaveLength(1);
    expect(stored.state.thoughts[0].content).toBe("Saved thought");
    expect(stored.state.captureDraft).toBe("Current draft");
  });

  it("uses empty string as default when localStorage has no captureDraft", () => {
    localStorage.setItem(
      STORAGE_KEY,
      JSON.stringify({ state: { thoughts: [] }, version: 1 }),
    );

    setBrainDumpState({ readStatus: "ready" });

    expect(useBrainDumpStore.getState().captureDraft).toBe("");
  });

  it("updates captureDraft without triggering suppressPersistWrite for thoughts", () => {
    const thought = makeThought({ content: "Existing thought" });
    setBrainDumpState({ thoughts: [thought] });

    const setItemSpy = vi.spyOn(Storage.prototype, "setItem");

    setBrainDumpCaptureDraft("New draft text");

    expect(setItemSpy).toHaveBeenCalled();
    const call = setItemSpy.mock.calls.find((c) => c[0].includes(STORAGE_KEY));
    expect(call).toBeDefined();
    const stored = JSON.parse(call![1]);
    expect(stored.state.thoughts).toHaveLength(1);
    expect(stored.state.captureDraft).toBe("New draft text");
  });
});
