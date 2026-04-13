import { describe, it, expect, vi, beforeEach } from "vitest";

vi.mock("@tauri-apps/api/core", () => ({ invoke: vi.fn() }));
import { invoke } from "@tauri-apps/api/core";
import { getReadingStats } from "./stats";

describe("stats ipc", () => {
  beforeEach(() => vi.mocked(invoke).mockReset());

  it("passes today", async () => {
    vi.mocked(invoke).mockResolvedValueOnce({
      totalSeconds: 0,
      daysRead: 0,
      last7: [],
    });
    await getReadingStats("2026-04-13");
    expect(invoke).toHaveBeenCalledWith("cmd_get_reading_stats", {
      today: "2026-04-13",
    });
  });
});
