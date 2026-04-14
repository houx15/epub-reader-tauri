import { useCallback, useEffect, useState } from "react";
import {
  exportNotesMarkdown,
  importNotesMarkdown,
} from "../../ipc/notes";
import type { Note } from "../../ipc/types";
import { NoteEditor } from "./NoteEditor";
import { useDeleteNote, useNotes, useUpsertNote } from "./useNotes";

interface Props {
  bookId: string;
  onClose: () => void;
  initialActiveNoteId?: string | null;
  initialNote?: Note | null;
}

export function NotebookPanel({
  bookId,
  onClose,
  initialActiveNoteId,
  initialNote,
}: Props) {
  const { data: notes = [] } = useNotes(bookId);
  const upsert = useUpsertNote(bookId);
  const del = useDeleteNote(bookId);
  const [activeId, setActiveId] = useState<string | null>(
    initialActiveNoteId ?? null,
  );

  useEffect(() => {
    if (initialActiveNoteId) setActiveId(initialActiveNoteId);
  }, [initialActiveNoteId]);

  const visibleNotes =
    initialNote && !notes.some((n) => n.id === initialNote.id)
      ? [...notes, initialNote]
      : notes;
  const active = visibleNotes.find((n) => n.id === activeId) ?? null;

  const handleExport = useCallback(async () => {
    try {
      const md = await exportNotesMarkdown(bookId);
      await navigator.clipboard?.writeText?.(md);
    } catch {
      /* ignore clipboard errors in non-browser envs */
    }
  }, [bookId]);

  const handleImport = useCallback(async () => {
    try {
      const md = await navigator.clipboard?.readText?.();
      if (md) await importNotesMarkdown(bookId, md);
    } catch {
      /* ignore clipboard errors in non-browser envs */
    }
  }, [bookId]);

  return (
    <aside
      role="complementary"
      aria-label="Notebook"
      className="notebook-panel"
    >
      <header className="notebook-panel__header">
        <strong>Notebook</strong>
        <div className="notebook-panel__actions">
          <button type="button" onClick={handleExport}>
            Export
          </button>
          <button type="button" onClick={handleImport}>
            Import
          </button>
          <button type="button" onClick={onClose} aria-label="Close">
            ×
          </button>
        </div>
      </header>
      <div className="notebook-panel__body">
        <ul className="notebook-panel__list">
          {visibleNotes.map((n: Note) => (
            <li key={n.id}>
              <button
                type="button"
                onClick={() => setActiveId(n.id)}
                className={
                  activeId === n.id
                    ? "notebook-panel__note notebook-panel__note--active"
                    : "notebook-panel__note"
                }
              >
                {n.contentMd.slice(0, 40) || "(empty)"}
              </button>
            </li>
          ))}
        </ul>
        <div className="notebook-panel__editor">
          {active ? (
            <NoteEditor
              initialMarkdown={active.contentMd}
              onChange={({ json, markdown }) => {
                upsert.mutate({
                  id: active.id,
                  bookId,
                  contentJson: json,
                  contentMd: markdown,
                });
              }}
            />
          ) : (
            <div className="notebook-panel__empty">Select a note to edit</div>
          )}
          {active && (
            <button
              type="button"
              onClick={() => {
                del.mutate(active.id);
                setActiveId(null);
              }}
              className="notebook-panel__delete"
            >
              Delete note
            </button>
          )}
        </div>
      </div>
    </aside>
  );
}
