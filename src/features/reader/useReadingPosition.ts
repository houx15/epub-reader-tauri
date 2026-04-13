import { useCallback, useEffect, useRef } from "react";
import { savePosition } from "../../ipc/reading";

interface Pending {
  location: string;
  progress: number;
}

export function useReadingPosition(bookId: string) {
  const pendingRef = useRef<Pending | null>(null);
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const flush = useCallback(() => {
    if (timerRef.current !== null) {
      clearTimeout(timerRef.current);
      timerRef.current = null;
    }
    const pending = pendingRef.current;
    if (pending) {
      pendingRef.current = null;
      void savePosition(bookId, pending.location, pending.progress).catch(
        () => {},
      );
    }
  }, [bookId]);

  const onLocation = useCallback(
    (location: string, progress: number) => {
      pendingRef.current = { location, progress };
      if (timerRef.current !== null) clearTimeout(timerRef.current);
      timerRef.current = setTimeout(() => {
        timerRef.current = null;
        flush();
      }, 300);
    },
    [flush],
  );

  useEffect(() => {
    return () => {
      flush();
    };
  }, [flush]);

  return { onLocation };
}
