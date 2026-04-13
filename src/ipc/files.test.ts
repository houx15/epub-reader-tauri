import { describe, it, expect, vi, beforeEach } from "vitest";

vi.mock("@tauri-apps/api/core", () => ({ invoke: vi.fn() }));
import { invoke } from "@tauri-apps/api/core";
import * as f from "./files";

describe("files ipc", () => {
  beforeEach(() => vi.mocked(invoke).mockReset());

  it("pickBookFile + readBookBytes", async () => {
    vi.mocked(invoke)
      .mockResolvedValueOnce("/tmp/a.epub")
      .mockResolvedValueOnce([1, 2, 3]);
    const path = await f.pickBookFile();
    const bytes = await f.readBookBytes("x");
    expect(path).toBe("/tmp/a.epub");
    expect(bytes).toBeInstanceOf(Uint8Array);
    expect(invoke).toHaveBeenNthCalledWith(1, "pick_book_file");
    expect(invoke).toHaveBeenNthCalledWith(2, "read_book_bytes", { id: "x" });
  });
});
