import { useQuery } from "@tanstack/react-query";
import type { CSSProperties } from "react";
import { useCallback, useEffect, useRef, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import { readBookBytes } from "../../ipc/files";
import { openBook } from "../../ipc/library";
import type { Highlight, HighlightColor, Note } from "../../ipc/types";
import { NotebookPanel } from "../notebook/NotebookPanel";
import { useCreateHighlight, useHighlights } from "../notebook/useHighlights";
import { useUpsertNote } from "../notebook/useNotes";
import { FoliateView, type FoliateController } from "./FoliateView";
import { ReaderSettingsPanel } from "./ReaderSettingsPanel";
import { SelectionPopover } from "./SelectionPopover";
import { StatusBar } from "./StatusBar";
import { Toolbar } from "./Toolbar";
import { useKeyboardNav } from "./useKeyboardNav";
import { useReadingPosition } from "./useReadingPosition";
import { useReadingTimer } from "./useReadingTimer";
import { useSettings } from "./useSettings";

interface Selection {
  text: string;
  location: string;
  position?: { x: number; y: number };
}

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
  const [readerState, setReaderState] = useState<{
    bookId: string;
    loaded: boolean;
    error: string | null;
  }>({ bookId, loaded: false, error: null });
  const [selection, setSelection] = useState<Selection | null>(null);
  const [notebookOpen, setNotebookOpen] = useState<boolean>(false);
  const [initialNote, setInitialNote] = useState<Note | null>(null);
  const [initialHighlight, setInitialHighlight] = useState<Highlight | null>(
    null,
  );
  const [settingsOpen, setSettingsOpen] = useState<boolean>(false);
  const { settings, update: updateSetting } = useSettings(bookId);

  useEffect(() => {
    setProgress(initialProgress);
  }, [initialProgress]);

  const { onLocation } = useReadingPosition(bookId);
  const { markActive } = useReadingTimer(bookId);
  const controllerRef = useRef<FoliateController | null>(null);

  const createHighlight = useCreateHighlight(bookId);
  const { data: highlights = [] } = useHighlights(bookId);
  const upsertNote = useUpsertNote(bookId);

  const handleLocationChanged = useCallback(
    (location: string, prog: number) => {
      setProgress(prog);
      onLocation(location, prog);
      markActive();
    },
    [onLocation, markActive],
  );

  const handleSelectionChanged = useCallback((sel: Selection & { x?: number; y?: number }) => {
    if (!sel.text.trim() || !sel.location) {
      setSelection(null);
      return;
    }
    setSelection({
      text: sel.text,
      location: sel.location,
      position:
        typeof sel.x === "number" && typeof sel.y === "number"
          ? { x: sel.x, y: sel.y }
          : undefined,
    });
  }, []);

  const handleReaderLoaded = useCallback(() => {
    setReaderState({ bookId, loaded: true, error: null });
  }, [bookId]);

  const handleReaderError = useCallback(
    (message: string) => {
      setReaderState({ bookId, loaded: false, error: message });
    },
    [bookId],
  );

  const readerLoaded =
    readerState.bookId === bookId ? readerState.loaded : false;
  const readerError = readerState.bookId === bookId ? readerState.error : null;

  const handlePickColor = useCallback(
    (color: HighlightColor) => {
      if (!selection) return;
      createHighlight.mutate({
        bookId,
        location: selection.location,
        text: selection.text,
        color,
      });
      setSelection(null);
    },
    [bookId, createHighlight, selection],
  );

  const handleUnderline = useCallback(() => {
    if (!selection) return;
    createHighlight.mutate({
      bookId,
      location: selection.location,
      text: selection.text,
      color: "underline",
    });
    setSelection(null);
  }, [bookId, createHighlight, selection]);

  const handleAddNote = useCallback(() => {
    if (!selection) return;
    const sel = selection;
    upsertNote.mutate(
      { bookId, contentJson: "{}", contentMd: "" },
      {
        onSuccess: (note) => {
          setInitialNote(note);
          createHighlight.mutate(
            {
              bookId,
              location: sel.location,
              text: sel.text,
              color: "yellow",
              noteId: note.id,
            },
            {
              onSuccess: (highlight) => {
                setInitialHighlight(highlight);
                setNotebookOpen(true);
              },
            },
          );
        },
      },
    );
    setSelection(null);
  }, [bookId, createHighlight, selection, upsertNote]);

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
    <div
      className="reader-screen"
      style={
        {
          "--notes-font-size": `${settings?.notesFontSize ?? 14}px`,
        } as CSSProperties
      }
    >
      <Toolbar
        title={book.title}
        author={book.author}
        onBack={handleBack}
        onToggleNotebook={() => setNotebookOpen((v) => !v)}
        onToggleSettings={() => setSettingsOpen((v) => !v)}
      />
      <main className="reader-screen__view">
        <FoliateView
          bytes={bytes}
          format={book.format}
          initialLocation={position?.location ?? null}
          onBookLoaded={handleReaderLoaded}
          onReaderError={handleReaderError}
          onLocationChanged={handleLocationChanged}
          onController={(c) => {
            controllerRef.current = c;
          }}
          onSelectionChanged={handleSelectionChanged}
          settings={settings ?? null}
          highlights={highlights}
        />
        {!readerLoaded && !readerError ? (
          <div className="reader-screen__overlay" role="status">
            Opening book…
          </div>
        ) : null}
        {readerError ? (
          <div
            className="reader-screen__overlay reader-screen__overlay--error"
            role="alert"
          >
            {readerError}
          </div>
        ) : null}
        <SelectionPopover
          selection={selection}
          onHighlight={handlePickColor}
          onUnderline={handleUnderline}
          onAddNote={handleAddNote}
          onDismiss={() => setSelection(null)}
        />
        {notebookOpen ? (
          <NotebookPanel
            bookId={bookId}
            initialNote={initialNote}
            initialHighlight={initialHighlight}
            onClose={() => setNotebookOpen(false)}
          />
        ) : null}
      </main>
      {settingsOpen && settings ? (
        <ReaderSettingsPanel
          settings={settings}
          onChange={(field, value) => updateSetting(field, value)}
          onClose={() => setSettingsOpen(false)}
        />
      ) : null}
      <StatusBar progress={progress} />
    </div>
  );
}
