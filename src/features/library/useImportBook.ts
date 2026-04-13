import { useQueryClient } from "@tanstack/react-query";
import { useCallback } from "react";
import { pickBookFile } from "../../ipc/files";
import { importBook } from "../../ipc/library";
import { RECENT_BOOKS_KEY } from "./useRecentBooks";

export function useImportBook() {
  const qc = useQueryClient();
  const pickAndImport = useCallback(async (): Promise<string | null> => {
    const path = await pickBookFile();
    if (!path) return null;
    const book = await importBook(path);
    qc.invalidateQueries({ queryKey: RECENT_BOOKS_KEY });
    return book.id;
  }, [qc]);
  return { pickAndImport };
}
