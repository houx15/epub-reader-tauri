import { call } from "./invoke";

export const pickBookFile = () => call<string | null>("pick_book_file");

export async function readBookBytes(id: string): Promise<Uint8Array> {
  const arr = await call<number[]>("read_book_bytes", { id });
  return Uint8Array.from(arr);
}
