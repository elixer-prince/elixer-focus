import { createPersistOptions, simpleMigrate } from "./persist-config";

type ExampleState = {
  count: number;
};

describe("persist config", () => {
  beforeEach(() => {
    localStorage.clear();
  });

  it("round trips serialized state through local storage", () => {
    const options = createPersistOptions<ExampleState>({
      name: "example-storage",
      version: 3,
      migrate: simpleMigrate<ExampleState>,
    });
    const storage = options.storage;
    const value = { state: { count: 4 }, version: 3 };

    storage.setItem("example-storage", value);

    expect(localStorage.getItem("example-storage")).toBe(JSON.stringify(value));
    expect(storage.getItem("example-storage")).toEqual(value);
  });

  it("removes a serialized value from local storage", () => {
    const options = createPersistOptions<ExampleState>({
      name: "example-storage",
      version: 1,
      migrate: simpleMigrate<ExampleState>,
    });
    options.storage.setItem("example-storage", {
      state: { count: 4 },
      version: 1,
    });

    options.storage.removeItem("example-storage");

    expect(localStorage.getItem("example-storage")).toBeNull();
  });

  it("preserves the configured name, version, and migration", () => {
    const migrate = (state: unknown): ExampleState => state as ExampleState;
    const options = createPersistOptions<ExampleState>({
      name: "configured-storage",
      version: 4,
      migrate,
    });

    expect(options.name).toBe("configured-storage");
    expect(options.version).toBe(4);
    expect(options.migrate).toBe(migrate);
    expect(options).not.toHaveProperty("partialize");
  });

  it("passes through a supplied partialize function", () => {
    const partialize = (state: ExampleState) => ({ count: state.count });
    const options = createPersistOptions<ExampleState>({
      name: "partial-storage",
      version: 1,
      migrate: simpleMigrate<ExampleState>,
      partialize,
    });

    expect(options.partialize).toBe(partialize);
  });

  it("keeps simple migration state unchanged", () => {
    const state = { count: 4 };

    expect(simpleMigrate<ExampleState>(state, 2)).toBe(state);
  });
});
