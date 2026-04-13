import { invoke } from "@tauri-apps/api/core";
import { parseAppError } from "./errors";

export async function call<T>(
  command: string,
  args?: Record<string, unknown>,
): Promise<T> {
  try {
    return (await invoke(command, args)) as T;
  } catch (raw) {
    throw parseAppError(raw);
  }
}
