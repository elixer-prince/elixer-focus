import { create } from "zustand";
import { createPersistOptions, persist, simpleMigrate } from "./persist-config";

export const DEFAULT_THEME = "dark";

export type ThemeState = {
  currentTheme: string;
  createdAt: number;
  updatedAt: number;
  themeSyncInitialized: boolean;
  themeSyncRequestStarted: boolean;
  themeSyncRequestInFlight: boolean;
  themeSelectionChangedDuringSync: boolean;
  themeSyncNeedsPush: boolean;
};

type ThemeActions = {
  setCurrentTheme: (theme: string) => void;
};

const migrateThemeState = (
  persistedState: unknown,
  version: number,
): ThemeState & ThemeActions => {
  const state = simpleMigrate<Partial<ThemeState>>(persistedState, version);
  const now = Date.now();

  return {
    currentTheme:
      typeof state.currentTheme === "string"
        ? state.currentTheme
        : DEFAULT_THEME,
    createdAt: typeof state.createdAt === "number" ? state.createdAt : now,
    updatedAt: typeof state.updatedAt === "number" ? state.updatedAt : now,
    themeSyncInitialized: version >= 2 && state.themeSyncInitialized === true,
    themeSyncRequestStarted:
      version >= 2 && state.themeSyncRequestStarted === true,
    themeSyncRequestInFlight: false,
    themeSelectionChangedDuringSync:
      state.themeSelectionChangedDuringSync === true,
    themeSyncNeedsPush: state.themeSyncNeedsPush === true,
  } as ThemeState & ThemeActions;
};

export const useThemeStore = create<ThemeState & ThemeActions>()(
  persist(
    (set) => ({
      currentTheme: DEFAULT_THEME,
      createdAt: Date.now(),
      updatedAt: Date.now(),
      themeSyncInitialized: false,
      themeSyncRequestStarted: false,
      themeSyncRequestInFlight: false,
      themeSelectionChangedDuringSync: false,
      themeSyncNeedsPush: false,
      setCurrentTheme: (theme: string) =>
        set((state) => {
          if (state.currentTheme === theme) return state;

          return {
            currentTheme: theme,
            updatedAt: Math.max(Date.now(), state.updatedAt + 1),
            themeSelectionChangedDuringSync:
              state.themeSelectionChangedDuringSync ||
              state.themeSyncRequestInFlight ||
              (state.themeSyncRequestStarted && !state.themeSyncInitialized),
          };
        }),
    }),
    createPersistOptions<ThemeState & ThemeActions>({
      name: "theme-storage",
      version: 2,
      migrate: migrateThemeState,
      partialize: (state) => ({
        currentTheme: state.currentTheme,
        createdAt: state.createdAt,
        updatedAt: state.updatedAt,
        themeSyncInitialized: state.themeSyncInitialized,
        themeSyncRequestStarted: state.themeSyncRequestStarted,
        themeSelectionChangedDuringSync: state.themeSelectionChangedDuringSync,
        themeSyncNeedsPush: state.themeSyncNeedsPush,
      }),
    }),
  ),
);

export const useCurrentTheme = () =>
  useThemeStore((state) => state.currentTheme);

export const useSetCurrentTheme = () =>
  useThemeStore((state) => state.setCurrentTheme);
