import { useQuery, useQueryClient, useMutation } from "@tanstack/react-query";
import {
  createHighlight,
  deleteHighlight,
  listHighlights,
  updateHighlight,
} from "../../ipc/highlights";
import type { Highlight, HighlightPatch, NewHighlight } from "../../ipc/types";

export const HIGHLIGHTS_KEY = (bookId: string) =>
  ["highlights", bookId] as const;

export function useHighlights(bookId: string) {
  return useQuery<Highlight[]>({
    queryKey: HIGHLIGHTS_KEY(bookId),
    queryFn: () => listHighlights(bookId),
    enabled: !!bookId,
  });
}

export function useCreateHighlight(bookId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (input: NewHighlight) => createHighlight(input),
    onSuccess: () => qc.invalidateQueries({ queryKey: HIGHLIGHTS_KEY(bookId) }),
  });
}

export function useUpdateHighlight(bookId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ id, patch }: { id: string; patch: HighlightPatch }) =>
      updateHighlight(id, patch),
    onSuccess: () => qc.invalidateQueries({ queryKey: HIGHLIGHTS_KEY(bookId) }),
  });
}

export function useDeleteHighlight(bookId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => deleteHighlight(id),
    onSuccess: () => qc.invalidateQueries({ queryKey: HIGHLIGHTS_KEY(bookId) }),
  });
}
