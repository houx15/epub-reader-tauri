import { describe, it, expect, vi, beforeEach } from "vitest";
import { AppError } from "./errors";

vi.mock("@tauri-apps/api/core", () => ({
  invoke: vi.fn(),
}));

import { invoke as tauriInvoke } from "@tauri-apps/api/core";
import { call } from "./invoke";

describe("call", () => {
  beforeEach(() => {
    vi.mocked(tauriInvoke).mockReset();
  });

  it("delegates to tauri invoke and returns the value", async () => {
    vi.mocked(tauriInvoke).mockResolvedValue({ id: "x" });
    const result = await call<{ id: string }>("some_command", { foo: 1 });
    expect(tauriInvoke).toHaveBeenCalledWith("some_command", { foo: 1 });
    expect(result).toEqual({ id: "x" });
  });

  it("wraps errors as AppError", async () => {
    vi.mocked(tauriInvoke).mockRejectedValue({ kind: "NotFound", message: "x" });
    await expect(call("bad", {})).rejects.toBeInstanceOf(AppError);
  });
});
