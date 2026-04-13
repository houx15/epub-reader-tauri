import { call } from "./invoke";
import type { Settings } from "./types";

export const getSettings = (bookId?: string | null) =>
  call<Settings>("cmd_get_settings", { bookId: bookId ?? null });

export const setSetting = (
  bookId: string | null,
  key: keyof Settings | string,
  value: string,
) => call<void>("cmd_set_setting", { bookId, key, value });
