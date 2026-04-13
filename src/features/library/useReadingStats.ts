import { useQuery } from "@tanstack/react-query";
import { getReadingStats } from "../../ipc/stats";

export function useReadingStats(today: string) {
  return useQuery({
    queryKey: ["reading-stats", today],
    queryFn: () => getReadingStats(today),
    staleTime: 60_000,
  });
}
