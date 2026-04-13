import { useCallback, useState } from "react";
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
}

export function NotebookPanel({ bookId, onClose, initialActiveNoteId }: Props) {
  const { data: notes = [] } = useNotes(bookId);
  const upsert = useUpsertNote(bookId);
  const del = useDeleteNote(bookId);
  const [activeId, setActiveId] = useState<string | null>(
    initialActiveNoteId ?? null,
  );

  const active = notes.find((n) => n.id === activeId) ?? null;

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
      style={{
        position: "absolute",
        right: 0,
        top: 0,
        bottom: 0,
        width: 360,
        background: "#fff",
        borderLeft: "1px solid #eee",
        display: "flex",
        flexDirection: "column",
      }}
    >
      <header
        style={{
          display: "flex",
          justifyContent: "space-between",
          padding: 12,
          borderBottom: "1px solid #eee",
        }}
      >
        <strong>Notebook</strong>
        <div style={{ display: "flex", gap: 8 }}>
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
      <div style={{ display: "flex", flex: 1, minHeight: 0 }}>
        <ul
          style={{
            listStyle: "none",
            margin: 0,
            padding: 8,
            width: 140,
            borderRight: "1px solid #eee",
            overflowY: "auto",
          }}
        >
          {notes.map((n: Note) => (
            <li key={n.id}>
              <button
                type="button"
                onClick={() => setActiveId(n.id)}
                style={{
                  width: "100%",
                  textAlign: "left",
                  padding: 6,
                  background: activeId === n.id ? "#f0f0f0" : "transparent",
                  border: 0,
                  cursor: "pointer",
                }}
              >
                {n.contentMd.slice(0, 40) || "(empty)"}
              </button>
            </li>
          ))}
        </ul>
        <div style={{ flex: 1, padding: 12, overflow: "auto" }}>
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
            <div style={{ color: "#888" }}>Select a note to edit</div>
          )}
          {active && (
            <button
              type="button"
              onClick={() => {
                del.mutate(active.id);
                setActiveId(null);
              }}
              style={{ marginTop: 12 }}
            >
              Delete note
            </button>
          )}
        </div>
      </div>
    </aside>
  );
}
