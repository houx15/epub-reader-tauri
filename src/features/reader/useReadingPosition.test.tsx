import { act, renderHook } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { useReadingPosition } from "./useReadingPosition";

vi.mock("../../ipc/reading", () => ({
  savePosition: vi.fn(() => Promise.resolve()),
}));

import { savePosition } from "../../ipc/reading";

describe("useReadingPosition", () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.mocked(savePosition).mockClear();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it("debounces rapid calls and saves latest value after 300ms", async () => {
    const { result } = renderHook(() => useReadingPosition("book-1"));

    act(() => {
      result.current.onLocation("loc-a", 0.1);
      result.current.onLocation("loc-b", 0.2);
    });

    expect(savePosition).not.toHaveBeenCalled();

    await act(async () => {
      vi.advanceTimersByTime(310);
    });

    expect(savePosition).toHaveBeenCalledTimes(1);
    expect(savePosition).toHaveBeenCalledWith("book-1", "loc-b", 0.2);
  });

  it("flushes pending save on unmount", async () => {
    const { result, unmount } = renderHook(() => useReadingPosition("book-2"));
    act(() => {
      result.current.onLocation("loc-x", 0.5);
    });
    unmount();
    expect(savePosition).toHaveBeenCalledWith("book-2", "loc-x", 0.5);
  });
});
