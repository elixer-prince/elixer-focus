import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import {
  createIndexedDbStorage,
  type IndexedDbKeyValueBackend,
} from "./indexeddb-storage";

type ExampleState = {
  entries: string[];
};

const createMemoryBackend = (): IndexedDbKeyValueBackend => {
  const values = new Map<string, unknown>();

  return {
    get: vi.fn(async (key) => values.get(key)),
    set: vi.fn(async (key, value) => {
      values.set(key, value);
    }),
    delete: vi.fn(async (key) => {
      values.delete(key);
    }),
  };
};

describe("IndexedDB persist storage", () => {
  beforeEach(() => {
    localStorage.clear();
  });

  afterEach(() => {
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
    localStorage.clear();
  });

  it("migrates a legacy localStorage value after writing it to IndexedDB", async () => {
    const backend = createMemoryBackend();
    const value = { state: { entries: ["saved"] }, version: 1 };
    localStorage.setItem("journal-storage", JSON.stringify(value));
    const storage = createIndexedDbStorage<ExampleState>({ backend });

    await expect(storage.getItem("journal-storage")).resolves.toEqual(value);

    expect(backend.set).toHaveBeenCalledWith("journal-storage", value);
    expect(localStorage.getItem("journal-storage")).toBeNull();
  });

  it("does not warn when IndexedDB is unavailable and there is no saved data", async () => {
    vi.stubGlobal("indexedDB", undefined);
    const backend = createMemoryBackend();
    vi.mocked(backend.get).mockRejectedValue(new Error("unavailable"));
    const onIssue = vi.fn();
    const storage = createIndexedDbStorage<ExampleState>({ backend, onIssue });

    await expect(storage.getItem("journal-storage")).resolves.toBeNull();

    expect(onIssue).not.toHaveBeenCalled();
  });

  it("preserves legacy data when IndexedDB cannot accept its migration", async () => {
    const backend = createMemoryBackend();
    vi.mocked(backend.set).mockRejectedValue(new Error("quota exceeded"));
    const value = { state: { entries: ["saved"] }, version: 1 };
    localStorage.setItem("journal-storage", JSON.stringify(value));
    const storage = createIndexedDbStorage<ExampleState>({ backend });

    await expect(storage.getItem("journal-storage")).resolves.toEqual(value);

    expect(localStorage.getItem("journal-storage")).toBe(JSON.stringify(value));
  });

  it("keeps using localStorage when IndexedDB is unavailable", async () => {
    const backend = createMemoryBackend();
    vi.mocked(backend.set).mockRejectedValue(new Error("quota exceeded"));
    const onIssue = vi.fn();
    const storage = createIndexedDbStorage<ExampleState>({ backend, onIssue });
    const value = { state: { entries: ["saved"] }, version: 1 };

    await storage.setItem("journal-storage", value);

    expect(
      JSON.parse(
        localStorage.getItem("indexeddb-fallback:journal-storage") ?? "null",
      ),
    ).toEqual(value);
    expect(onIssue).toHaveBeenCalledWith("fallback", expect.any(Error));
    await expect(storage.getItem("journal-storage")).resolves.toEqual(value);
  });

  it("reports when both IndexedDB and the local fallback cannot save", async () => {
    const backend = createMemoryBackend();
    vi.mocked(backend.set).mockRejectedValue(new Error("IndexedDB failed"));
    vi.spyOn(Storage.prototype, "setItem").mockImplementation(() => {
      throw new Error("localStorage failed");
    });
    const onIssue = vi.fn();
    const storage = createIndexedDbStorage<ExampleState>({ backend, onIssue });

    await storage.setItem("journal-storage", {
      state: { entries: ["unsaved"] },
      version: 1,
    });

    expect(onIssue).toHaveBeenCalledWith("save-failed", expect.any(Error));
  });
});
