import { describe, it, expect, vi, beforeEach } from "vitest";

vi.mock("@tauri-apps/api/core", () => ({ invoke: vi.fn() }));
import { invoke } from "@tauri-apps/api/core";
import * as r from "./reading";

describe("reading ipc", () => {
  beforeEach(() => vi.mocked(invoke).mockReset());

  it("get/save position", async () => {
    vi.mocked(invoke).mockResolvedValue(null);
    await r.getPosition("b");
    await r.savePosition("b", "loc", 0.5);
    expect(invoke).toHaveBeenNthCalledWith(1, "get_position", { bookId: "b" });
    expect(invoke).toHaveBeenNthCalledWith(2, "save_position", {
      bookId: "b",
      location: "loc",
      progress: 0.5,
    });
  });

  it("logReadingTime passes seconds", async () => {
    vi.mocked(invoke).mockResolvedValue(undefined);
    await r.logReadingTime("b", 30);
    expect(invoke).toHaveBeenCalledWith("log_reading_time", { bookId: "b", seconds: 30 });
  });
});
