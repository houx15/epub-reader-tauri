import { call } from "./invoke";
import type { Highlight, HighlightPatch, NewHighlight } from "./types";

export const listHighlights = (bookId: string) =>
  call<Highlight[]>("list_highlights", { bookId });

export const createHighlight = (input: NewHighlight) =>
  call<Highlight>("create_highlight", { input });

export const updateHighlight = (id: string, patch: HighlightPatch) =>
  call<Highlight>("update_highlight", { id, patch });

export const deleteHighlight = (id: string) =>
  call<void>("delete_highlight", { id });
