import { describe, it, expect, vi, beforeEach } from "vitest";

vi.mock("@tauri-apps/api/core", () => ({ invoke: vi.fn() }));
import { invoke } from "@tauri-apps/api/core";
import * as lib from "./library";

describe("library ipc", () => {
  beforeEach(() => vi.mocked(invoke).mockReset());

  it("listRecent calls command with limit", async () => {
    vi.mocked(invoke).mockResolvedValue([]);
    await lib.listRecent(10);
    expect(invoke).toHaveBeenCalledWith("list_recent_books", { limit: 10 });
  });

  it("import calls with path", async () => {
    vi.mocked(invoke).mockResolvedValue({});
    await lib.importBook("/tmp/a.epub");
    expect(invoke).toHaveBeenCalledWith("import_book", { path: "/tmp/a.epub" });
  });

  it("open/delete/rescan pass id", async () => {
    vi.mocked(invoke).mockResolvedValue({});
    await lib.openBook("x");
    await lib.deleteBook("x");
    await lib.rescanBook("x");
    expect(invoke).toHaveBeenNthCalledWith(1, "open_book", { id: "x" });
    expect(invoke).toHaveBeenNthCalledWith(2, "delete_book", { id: "x" });
    expect(invoke).toHaveBeenNthCalledWith(3, "rescan_book", { id: "x" });
  });
});
