import { invoke } from "@tauri-apps/api/core";
import { parseAppError } from "./errors";

export async function call<T>(
  command: string,
  args?: Record<string, unknown>,
): Promise<T> {
  try {
    const result =
      args === undefined ? await invoke(command) : await invoke(command, args);
    return result as T;
  } catch (raw) {
    throw parseAppError(raw);
  }
}
