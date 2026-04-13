import { useEffect } from "react";

interface KeyboardNavHandlers {
  onNext: () => void;
  onPrev: () => void;
}

export function useKeyboardNav({ onNext, onPrev }: KeyboardNavHandlers) {
  useEffect(() => {
    const handler = (event: KeyboardEvent) => {
      if (event.key === "ArrowRight" || event.key === " ") {
        onNext();
      } else if (event.key === "ArrowLeft") {
        onPrev();
      }
    };
    window.addEventListener("keydown", handler);
    return () => window.removeEventListener("keydown", handler);
  }, [onNext, onPrev]);
}
