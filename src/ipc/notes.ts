import { call } from "./invoke";
import type { Note, NoteInput } from "./types";

export const listNotes = (bookId: string) => call<Note[]>("list_notes", { bookId });

export const getNote = (id: string) => call<Note | null>("get_note", { id });

export const upsertNote = (input: NoteInput) => call<Note>("upsert_note", { input });

export const deleteNote = (id: string) => call<void>("delete_note", { id });

export const exportNotesMarkdown = (bookId: string) =>
  call<string>("export_notes_markdown", { bookId });

export const importNotesMarkdown = (bookId: string, md: string) =>
  call<Note[]>("import_notes_markdown", { bookId, md });
