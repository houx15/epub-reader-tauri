import { describe, it, expect, vi, beforeEach } from "vitest";

vi.mock("@tauri-apps/api/core", () => ({ invoke: vi.fn() }));
import { invoke } from "@tauri-apps/api/core";
import * as hl from "./highlights";

describe("highlights ipc", () => {
  beforeEach(() => vi.mocked(invoke).mockReset());

  it("list/create/update/delete", async () => {
    vi.mocked(invoke).mockResolvedValue([]);
    await hl.listHighlights("b");
    await hl.createHighlight({ bookId: "b", location: "l", text: "t", color: "yellow" });
    await hl.updateHighlight("h1", { color: "blue" });
    await hl.deleteHighlight("h1");
    expect(invoke).toHaveBeenNthCalledWith(1, "list_highlights", { bookId: "b" });
    expect(invoke).toHaveBeenNthCalledWith(2, "create_highlight", {
      input: { bookId: "b", location: "l", text: "t", color: "yellow" },
    });
    expect(invoke).toHaveBeenNthCalledWith(3, "update_highlight", {
      id: "h1",
      patch: { color: "blue" },
    });
    expect(invoke).toHaveBeenNthCalledWith(4, "delete_highlight", { id: "h1" });
  });
});
