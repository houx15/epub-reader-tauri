import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useCallback } from "react";
import { getSettings, setSetting } from "../../ipc/settings";
import type { Settings } from "../../ipc/types";

export function useSettings(bookId: string | null) {
  const qc = useQueryClient();
  const key = ["settings", bookId];
  const { data } = useQuery({
    queryKey: key,
    queryFn: () => getSettings(bookId),
    staleTime: Infinity,
  });

  const update = useCallback(
    async (field: keyof Settings, value: string) => {
      await setSetting(bookId, field, value);
      await qc.invalidateQueries({ queryKey: key });
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [bookId, qc],
  );

  return { settings: data, update };
}
