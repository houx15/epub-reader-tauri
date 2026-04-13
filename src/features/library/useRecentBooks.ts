import { useQuery } from "@tanstack/react-query";
import { listRecent } from "../../ipc/library";

export const RECENT_BOOKS_KEY = ["library", "recent"] as const;

export function useRecentBooks(limit = 20) {
  return useQuery({
    queryKey: [...RECENT_BOOKS_KEY, limit],
    queryFn: () => listRecent(limit),
  });
}
