import { DEFAULT_THEME, useThemeStore } from "./theme";

const resetThemeStore = () => {
  useThemeStore.setState({
    currentTheme: DEFAULT_THEME,
    createdAt: 0,
    updatedAt: 0,
    themeSyncInitialized: false,
    themeSyncRequestStarted: false,
    themeSyncRequestInFlight: false,
    themeSelectionChangedDuringSync: false,
    themeSyncNeedsPush: false,
  });
};

describe("theme store sync metadata", () => {
  beforeEach(() => {
    localStorage.clear();
    resetThemeStore();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it("adds migration timestamps to a legacy selected theme", async () => {
    const migrationTime = Date.parse("2026-12-08T10:00:00.000Z");
    vi.useFakeTimers();
    vi.setSystemTime(migrationTime);
    localStorage.setItem(
      "theme-storage",
      JSON.stringify({ state: { currentTheme: "forest" }, version: 1 }),
    );

    await useThemeStore.persist.rehydrate();

    expect(useThemeStore.getState()).toMatchObject({
      currentTheme: "forest",
      createdAt: migrationTime,
      updatedAt: migrationTime,
      themeSyncInitialized: false,
    });
  });

  it("marks a theme selection made after initial sync starts for preservation", () => {
    useThemeStore.setState({
      currentTheme: "cupcake",
      createdAt: 10_000,
      updatedAt: 10_000,
      themeSyncRequestStarted: true,
      themeSyncRequestInFlight: true,
    });

    useThemeStore.getState().setCurrentTheme("forest");

    expect(useThemeStore.getState()).toMatchObject({
      currentTheme: "forest",
      updatedAt: expect.any(Number),
      themeSelectionChangedDuringSync: true,
    });
    expect(useThemeStore.getState().updatedAt).toBeGreaterThan(10_000);
  });
});
