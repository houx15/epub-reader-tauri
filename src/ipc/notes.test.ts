import { describe, it, expect, vi, beforeEach } from "vitest";

vi.mock("@tauri-apps/api/core", () => ({ invoke: vi.fn() }));
import { invoke } from "@tauri-apps/api/core";
import * as n from "./notes";

describe("notes ipc", () => {
  beforeEach(() => vi.mocked(invoke).mockReset());

  it("all commands map to the right tauri handler", async () => {
    vi.mocked(invoke).mockResolvedValue([]);
    await n.listNotes("b");
    await n.getNote("n1");
    await n.upsertNote({ bookId: "b", contentJson: "{}", contentMd: "hi" });
    await n.deleteNote("n1");
    await n.exportNotesMarkdown("b");
    await n.importNotesMarkdown("b", "# md");
    expect(invoke).toHaveBeenNthCalledWith(1, "list_notes", { bookId: "b" });
    expect(invoke).toHaveBeenNthCalledWith(2, "get_note", { id: "n1" });
    expect(invoke).toHaveBeenNthCalledWith(3, "upsert_note", {
      input: { bookId: "b", contentJson: "{}", contentMd: "hi" },
    });
    expect(invoke).toHaveBeenNthCalledWith(4, "delete_note", { id: "n1" });
    expect(invoke).toHaveBeenNthCalledWith(5, "export_notes_markdown", { bookId: "b" });
    expect(invoke).toHaveBeenNthCalledWith(6, "import_notes_markdown", {
      bookId: "b",
      md: "# md",
    });
  });
});
