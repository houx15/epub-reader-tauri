import { useQuery, useQueryClient, useMutation } from "@tanstack/react-query";
import { deleteNote, listNotes, upsertNote } from "../../ipc/notes";
import type { Note, NoteInput } from "../../ipc/types";

export const NOTES_KEY = (bookId: string) => ["notes", bookId] as const;

export function useNotes(bookId: string) {
  return useQuery<Note[]>({
    queryKey: NOTES_KEY(bookId),
    queryFn: () => listNotes(bookId),
    enabled: !!bookId,
  });
}

export function useUpsertNote(bookId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (input: NoteInput) => upsertNote(input),
    onSuccess: (note) => {
      qc.setQueryData<Note[]>(NOTES_KEY(bookId), (notes = []) => {
        const next = notes.filter((n) => n.id !== note.id);
        return [...next, note];
      });
    },
  });
}

export function useDeleteNote(bookId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => deleteNote(id),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: NOTES_KEY(bookId) });
    },
  });
}
