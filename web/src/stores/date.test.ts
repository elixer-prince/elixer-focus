import { act, renderHook } from "@testing-library/react";
import dayjs from "dayjs";
import {
  timeFormatPatterns,
  useCurrentTime,
  useSetTimeFormat,
  useTimeFormat,
  useUpdateCurrentTime,
} from "./date";

describe("date store persistence", () => {
  beforeEach(() => {
    localStorage.clear();
    vi.useFakeTimers();
    vi.setSystemTime(new Date(2026, 11, 10, 13, 5, 6));
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it("persists the selected time format without persisting the current time", () => {
    const { result } = renderHook(() => useSetTimeFormat());

    act(() => result.current("24h"));

    expect(renderHook(() => useTimeFormat()).result.current).toBe("24h");
    expect(
      JSON.parse(localStorage.getItem("date-store") ?? "{}"),
    ).toMatchObject({
      state: { timeFormat: "24h" },
      version: 1,
    });
    expect(
      JSON.parse(localStorage.getItem("date-store") ?? "{}").state,
    ).not.toHaveProperty("currentTime");
  });

  it("formats current time using the selected format", () => {
    const { result: setTimeFormat } = renderHook(() => useSetTimeFormat());
    const { result: updateCurrentTime } = renderHook(() =>
      useUpdateCurrentTime(),
    );

    act(() => {
      setTimeFormat.current("24h");
      updateCurrentTime.current();
    });

    expect(renderHook(() => useCurrentTime()).result.current).toBe(
      dayjs().format(timeFormatPatterns["24h"]),
    );
  });
});
