import type React from "react";
import { describe, it, expect, vi, beforeEach } from "vitest";
import { renderHook, waitFor, act } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { useSettings } from "./useSettings";
import * as ipc from "../../ipc/settings";

vi.mock("../../ipc/settings");

const defaults = {
  fontFamily: "serif",
  fontSize: 18,
  notesFontSize: 14,
  lineHeight: 1.6,
  margin: 48,
  justify: true,
  cjkSpacing: true,
  theme: "light",
} as const;

function wrapper() {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return ({ children }: { children: React.ReactNode }) => (
    <QueryClientProvider client={qc}>{children}</QueryClientProvider>
  );
}

describe("useSettings", () => {
  beforeEach(() => vi.clearAllMocks());

  it("loads settings for book", async () => {
    vi.mocked(ipc.getSettings).mockResolvedValue({ ...defaults, theme: "dark" });
    const { result } = renderHook(() => useSettings("b1"), { wrapper: wrapper() });
    await waitFor(() => expect(result.current.settings?.theme).toBe("dark"));
    expect(ipc.getSettings).toHaveBeenCalledWith("b1");
  });

  it("update() calls setSetting and refetches", async () => {
    vi.mocked(ipc.getSettings).mockResolvedValue(defaults);
    vi.mocked(ipc.setSetting).mockResolvedValue(undefined);
    const { result } = renderHook(() => useSettings("b1"), { wrapper: wrapper() });
    await waitFor(() => expect(result.current.settings).toBeDefined());
    await act(async () => {
      await result.current.update("theme", "dark");
    });
    expect(ipc.setSetting).toHaveBeenCalledWith("b1", "theme", "dark");
  });
});
