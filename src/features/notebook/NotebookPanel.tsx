import { useCallback, useEffect, useMemo, useState } from "react";
import { exportNotesMarkdown } from "../../ipc/notes";
import type { Highlight, Note } from "../../ipc/types";
import {
  useDeleteHighlight,
  useHighlights,
  useUpdateHighlight,
} from "./useHighlights";
import { useDeleteNote, useNotes, useUpsertNote } from "./useNotes";

interface Props {
  bookId: string;
  onClose: () => void;
  initialNote?: Note | null;
  initialHighlight?: Highlight | null;
}

export function NotebookPanel({
  bookId,
  onClose,
  initialNote,
  initialHighlight,
}: Props) {
  const { data: notes = [] } = useNotes(bookId);
  const { data: highlights = [] } = useHighlights(bookId);
  const upsert = useUpsertNote(bookId);
  const deleteNote = useDeleteNote(bookId);
  const updateHighlight = useUpdateHighlight(bookId);
  const deleteHighlight = useDeleteHighlight(bookId);

  const visibleNotes = useMemo(
    () =>
      initialNote && !notes.some((n) => n.id === initialNote.id)
        ? [...notes, initialNote]
        : notes,
    [initialNote, notes],
  );
  const notesById = useMemo(
    () => new Map(visibleNotes.map((note) => [note.id, note])),
    [visibleNotes],
  );

  const visibleHighlights = useMemo(
    () =>
      initialHighlight &&
      !highlights.some((h) => h.id === initialHighlight.id)
        ? [...highlights, initialHighlight]
        : highlights,
    [highlights, initialHighlight],
  );
  const sortedHighlights = useMemo(
    () => [...visibleHighlights].sort((a, b) => a.createdAt - b.createdAt),
    [visibleHighlights],
  );

  const handleExport = useCallback(async () => {
    try {
      const md = await exportNotesMarkdown(bookId);
      await navigator.clipboard?.writeText?.(md);
    } catch {
      /* ignore clipboard errors in non-browser envs */
    }
  }, [bookId]);

  const handleAnnotationBlur = useCallback(
    async (highlight: Highlight, markdown: string) => {
      const currentNote = highlight.noteId
        ? notesById.get(highlight.noteId)
        : null;

      if (currentNote && currentNote.contentMd === markdown) return;
      if (!currentNote && !markdown.trim()) return;

      const note = await upsert.mutateAsync({
        id: currentNote?.id,
        bookId,
        contentJson: "{}",
        contentMd: markdown,
      });

      if (!highlight.noteId) {
        updateHighlight.mutate({
          id: highlight.id,
          patch: { noteId: { op: "set", value: note.id } },
        });
      }
    },
    [bookId, notesById, updateHighlight, upsert],
  );

  const handleDeleteHighlight = useCallback(
    (highlight: Highlight) => {
      deleteHighlight.mutate(highlight.id);
      if (highlight.noteId) {
        deleteNote.mutate(highlight.noteId);
      }
    },
    [deleteHighlight, deleteNote],
  );

  return (
    <aside
      role="complementary"
      aria-label="Notebook"
      className="notebook-panel"
    >
      <header className="notebook-header">
        <h3 className="notebook-title">笔记本</h3>
        <div className="notebook-actions">
          <button
            type="button"
            className="notebook-btn notebook-btn-export"
            onClick={handleExport}
          >
            Export
          </button>
          <button
            type="button"
            className="notebook-btn notebook-btn-close"
            onClick={onClose}
            aria-label="Close"
          >
            ×
          </button>
        </div>
      </header>
      <div className="notebook-content">
        {sortedHighlights.length === 0 ? (
          <div className="notebook-empty">
            <p>暂无高亮笔记</p>
            <p className="notebook-empty-hint">
              Select text while reading to add highlights.
            </p>
          </div>
        ) : (
          <div className="notebook-chapter">
            <div className="notebook-chapter-header">
              <span className="notebook-chapter-toggle">▼</span>
              <span className="notebook-chapter-title">Current book</span>
              <span className="notebook-chapter-count">
                ({sortedHighlights.length})
              </span>
            </div>
            <div className="notebook-chapter-entries">
              {sortedHighlights.map((highlight) => {
                const note = highlight.noteId
                  ? notesById.get(highlight.noteId)
                  : null;
                return (
                  <NotebookHighlightEntry
                    key={highlight.id}
                    highlight={highlight}
                    annotation={note?.contentMd ?? ""}
                    onAnnotationBlur={(markdown) =>
                      handleAnnotationBlur(highlight, markdown)
                    }
                    onDelete={() => handleDeleteHighlight(highlight)}
                  />
                );
              })}
            </div>
          </div>
        )}
      </div>
      <div className="notebook-footer">
        <span>{sortedHighlights.length} 条高亮</span>
      </div>
    </aside>
  );
}

function NotebookHighlightEntry({
  highlight,
  annotation,
  onAnnotationBlur,
  onDelete,
}: {
  highlight: Highlight;
  annotation: string;
  onAnnotationBlur: (markdown: string) => void;
  onDelete: () => void;
}) {
  const [draft, setDraft] = useState(annotation);

  useEffect(() => {
    setDraft(annotation);
  }, [annotation]);

  return (
    <article
      className="notebook-entry"
      style={{ borderLeftColor: highlightColorToHex(highlight.color) }}
    >
      <div className="notebook-entry-header">
        <span className="notebook-entry-chapter">Current book</span>
        <div className="notebook-entry-header-right">
          <span className="notebook-entry-meta">
            {formatHighlightDate(highlight.createdAt)}
          </span>
          <button
            type="button"
            className="notebook-entry-delete"
            onClick={onDelete}
            aria-label={`Delete highlight ${highlight.text}`}
          >
            ×
          </button>
        </div>
      </div>

      <blockquote className="notebook-entry-quote">
        “{highlight.text}”
      </blockquote>

      <textarea
        className="notebook-entry-annotation"
        aria-label={`Note for ${highlight.text}`}
        placeholder="添加笔记..."
        value={draft}
        onChange={(event) => setDraft(event.target.value)}
        onBlur={() => onAnnotationBlur(draft)}
        rows={2}
      />
    </article>
  );
}

function highlightColorToHex(color: Highlight["color"]) {
  switch (color) {
    case "green":
      return "#4CAF50";
    case "blue":
      return "#2196F3";
    case "pink":
      return "#E91E63";
    case "underline":
      return "#17231e";
    case "yellow":
    default:
      return "#FFEB3B";
  }
}

function formatHighlightDate(timestamp: number) {
  return new Date(timestamp).toLocaleDateString("zh-CN", {
    month: "short",
    day: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}
