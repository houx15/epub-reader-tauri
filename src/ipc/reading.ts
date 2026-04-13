import { call } from "./invoke";
import type { ReadingPosition } from "./types";

export const getPosition = (bookId: string) =>
  call<ReadingPosition | null>("get_position", { bookId });

export const savePosition = (
  bookId: string,
  location: string,
  progress: number,
) => call<void>("save_position", { bookId, location, progress });

export const logReadingTime = (bookId: string, seconds: number) =>
  call<void>("log_reading_time", { bookId, seconds });
