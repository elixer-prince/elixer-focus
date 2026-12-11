import { renderHook } from "@testing-library/react";
import useAppTheme from "@/hooks/useAppTheme";
import { DEFAULT_THEME, useThemeStore } from "@/stores/theme";

describe("useAppTheme", () => {
  beforeEach(() => {
    localStorage.clear();
    useThemeStore.setState({ currentTheme: DEFAULT_THEME });
    delete document.documentElement.dataset.theme;
  });

  it("resets an empty stored theme to the default", () => {
    useThemeStore.setState({ currentTheme: "" });

    const { result } = renderHook(() => useAppTheme());

    expect(result.current.currentTheme).toBe(DEFAULT_THEME);
    expect(result.current.isValidTheme).toBe(true);
    expect(useThemeStore.getState().currentTheme).toBe(DEFAULT_THEME);
    expect(document.documentElement.dataset.theme).toBe(DEFAULT_THEME);
  });

  it("resets a nonempty invalid stored theme to the default", () => {
    useThemeStore.setState({ currentTheme: "invalid-theme" });

    const { result } = renderHook(() => useAppTheme());

    expect(result.current.currentTheme).toBe(DEFAULT_THEME);
    expect(result.current.isValidTheme).toBe(true);
    expect(useThemeStore.getState().currentTheme).toBe(DEFAULT_THEME);
    expect(document.documentElement.dataset.theme).toBe(DEFAULT_THEME);
  });
});
