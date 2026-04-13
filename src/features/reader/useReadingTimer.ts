import { useCallback, useEffect, useRef } from "react";
import { logReadingTime } from "../../ipc/reading";

const TICK_MS = 30_000;
const ACTIVITY_WINDOW_MS = 60_000;

export function useReadingTimer(bookId: string) {
  const lastActivityRef = useRef<number>(Date.now());

  const markActive = useCallback(() => {
    lastActivityRef.current = Date.now();
  }, []);

  useEffect(() => {
    const id = setInterval(() => {
      const delta = Date.now() - lastActivityRef.current;
      if (delta <= ACTIVITY_WINDOW_MS) {
        void logReadingTime(bookId, 30).catch(() => {});
      }
    }, TICK_MS);
    return () => clearInterval(id);
  }, [bookId]);

  return { markActive };
}
