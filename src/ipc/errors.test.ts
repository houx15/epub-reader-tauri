import { describe, it, expect } from "vitest";
import { AppError, parseAppError } from "./errors";

describe("parseAppError", () => {
  it("converts Rust NotFound payload to AppError", () => {
    const raw = { kind: "NotFound", message: "book x" };
    const err = parseAppError(raw);
    expect(err).toBeInstanceOf(AppError);
    expect(err.kind).toBe("NotFound");
    expect(err.message).toBe("book x");
  });

  it("falls back to Io for unknown payloads", () => {
    const err = parseAppError("something blew up");
    expect(err.kind).toBe("Io");
    expect(err.message).toContain("something");
  });
});
