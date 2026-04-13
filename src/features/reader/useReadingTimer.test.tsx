import { act, renderHook } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { useReadingTimer } from "./useReadingTimer";

vi.mock("../../ipc/reading", () => ({
  logReadingTime: vi.fn(() => Promise.resolve()),
}));

import { logReadingTime } from "../../ipc/reading";

describe("useReadingTimer", () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(0);
    vi.mocked(logReadingTime).mockClear();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it("ticks every 30s and logs 30 seconds while active", () => {
    renderHook(() => useReadingTimer("book-1"));

    // First tick at 30s — lastActivity=0, now=30000, delta=30000 <= 60000 OK
    act(() => {
      vi.advanceTimersByTime(30_000);
    });
    expect(logReadingTime).toHaveBeenCalledTimes(1);
    expect(logReadingTime).toHaveBeenLastCalledWith("book-1", 30);

    // Second tick at 60s — delta=60000 <= 60000 OK
    act(() => {
      vi.advanceTimersByTime(30_000);
    });
    expect(logReadingTime).toHaveBeenCalledTimes(2);
  });

  it("skips tick when inactive more than 60s", () => {
    renderHook(() => useReadingTimer("book-2"));

    // Advance 70s: tick@30 (delta 30) ok; tick@60 (delta 60) ok
    act(() => {
      vi.advanceTimersByTime(70_000);
    });
    expect(logReadingTime).toHaveBeenCalledTimes(2);

    // Advance another 30s → tick@90 (delta 90 > 60) skip
    act(() => {
      vi.advanceTimersByTime(30_000);
    });
    expect(logReadingTime).toHaveBeenCalledTimes(2);
  });
});
