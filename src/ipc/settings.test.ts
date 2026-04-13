import { describe, it, expect, vi, beforeEach } from "vitest";

vi.mock("@tauri-apps/api/core", () => ({ invoke: vi.fn() }));
import { invoke } from "@tauri-apps/api/core";
import { getSettings, setSetting } from "./settings";

describe("settings ipc", () => {
  beforeEach(() => vi.mocked(invoke).mockReset());

  it("getSettings forwards bookId", async () => {
    vi.mocked(invoke).mockResolvedValueOnce({ theme: "dark" });
    await getSettings("b1");
    expect(invoke).toHaveBeenCalledWith("cmd_get_settings", { bookId: "b1" });
  });

  it("getSettings passes null bookId when undefined", async () => {
    vi.mocked(invoke).mockResolvedValueOnce({});
    await getSettings();
    expect(invoke).toHaveBeenCalledWith("cmd_get_settings", { bookId: null });
  });

  it("setSetting forwards key/value", async () => {
    vi.mocked(invoke).mockResolvedValueOnce(undefined);
    await setSetting(null, "theme", "dark");
    expect(invoke).toHaveBeenCalledWith("cmd_set_setting", {
      bookId: null,
      key: "theme",
      value: "dark",
    });
  });
});
