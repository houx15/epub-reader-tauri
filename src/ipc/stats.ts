import { call } from "./invoke";
import type { ReadingStats } from "./types";

export const getReadingStats = (today: string) =>
  call<ReadingStats>("cmd_get_reading_stats", { today });
