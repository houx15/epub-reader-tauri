import { useQuery } from "@tanstack/react-query";
import { useCallback, useEffect, useRef, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import { readBookBytes } from "../../ipc/files";
import { openBook } from "../../ipc/library";
import { FoliateView, type FoliateController } from "./FoliateView";
import { StatusBar } from "./StatusBar";
import { Toolbar } from "./Toolbar";
import { useKeyboardNav } from "./useKeyboardNav";
import { useReadingPosition } from "./useReadingPosition";
import { useReadingTimer } from "./useReadingTimer";

export function ReaderScreen() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const bookId = id ?? "";

  const { data, isLoading, isError } = useQuery({
    queryKey: ["book", bookId],
    queryFn: async () => {
      const [opened, bytes] = await Promise.all([
        openBook(bookId),
        readBookBytes(bookId),
      ]);
      return { opened, bytes };
    },
    enabled: !!bookId,
    staleTime: Infinity,
  });

  const initialProgress = data?.opened.position?.progress ?? 0;
  const [progress, setProgress] = useState<number>(0);

  useEffect(() => {
    setProgress(initialProgress);
  }, [initialProgress]);

  const { onLocation } = useReadingPosition(bookId);
  const { markActive } = useReadingTimer(bookId);
  const controllerRef = useRef<FoliateController | null>(null);

  const handleLocationChanged = useCallback(
    (location: string, prog: number) => {
      setProgress(prog);
      onLocation(location, prog);
      markActive();
    },
    [onLocation, markActive],
  );

  useKeyboardNav({
    onNext: () => {
      controllerRef.current?.nextPage();
      markActive();
    },
    onPrev: () => {
      controllerRef.current?.prevPage();
      markActive();
    },
  });

  const handleBack = useCallback(() => {
    navigate("/");
  }, [navigate]);

  if (isLoading) {
    return <div className="reader-screen reader-screen--loading">Loading…</div>;
  }

  if (isError || !data) {
    return (
      <div className="reader-screen reader-screen--error">
        Failed to open book.
      </div>
    );
  }

  const { opened, bytes } = data;
  const { book, position } = opened;

  return (
    <div className="reader-screen">
      <Toolbar title={book.title} author={book.author} onBack={handleBack} />
      <main className="reader-screen__view">
        <FoliateView
          bytes={bytes}
          format={book.format}
          initialLocation={position?.location ?? null}
          onLocationChanged={handleLocationChanged}
          onController={(c) => {
            controllerRef.current = c;
          }}
        />
      </main>
      <StatusBar progress={progress} />
    </div>
  );
}
