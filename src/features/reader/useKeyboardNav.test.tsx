import { renderHook } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { useKeyboardNav } from "./useKeyboardNav";

function fireKey(key: string) {
  window.dispatchEvent(new KeyboardEvent("keydown", { key }));
}

describe("useKeyboardNav", () => {
  it("calls onNext on ArrowRight and Space, onPrev on ArrowLeft", () => {
    const onNext = vi.fn();
    const onPrev = vi.fn();
    renderHook(() => useKeyboardNav({ onNext, onPrev }));

    fireKey("ArrowRight");
    fireKey(" ");
    fireKey("ArrowLeft");

    expect(onNext).toHaveBeenCalledTimes(2);
    expect(onPrev).toHaveBeenCalledTimes(1);
  });

  it("removes the listener on unmount", () => {
    const onNext = vi.fn();
    const onPrev = vi.fn();
    const { unmount } = renderHook(() => useKeyboardNav({ onNext, onPrev }));
    unmount();
    fireKey("ArrowRight");
    expect(onNext).not.toHaveBeenCalled();
  });
});
