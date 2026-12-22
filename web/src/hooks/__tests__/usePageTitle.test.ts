import { act, renderHook } from "@testing-library/react";
import usePageTitle from "@/hooks/usePageTitle";

describe("usePageTitle", () => {
  it("keeps timer, idle, and route titles in the required priority order", () => {
    const { result } = renderHook(() => usePageTitle());

    act(() => result.current.updatePageTitle("Elixer Focus - Journal"));
    act(() => result.current.displayIdleTimeInPageTitle(75));
    expect(document.title).toBe("01:15 - Idle");

    act(() => result.current.displayRemainingTimeInPageTitle(120, "Focus"));
    act(() => result.current.updatePageTitle("Elixer Focus - Profile"));
    expect(document.title).toBe("02:00 - Time to focus!");

    act(() => result.current.resetPageTitle());
    expect(document.title).toBe("01:15 - Idle");

    act(() => result.current.clearIdlePageTitle());
    expect(document.title).toBe("Elixer Focus - Profile");
  });
});
