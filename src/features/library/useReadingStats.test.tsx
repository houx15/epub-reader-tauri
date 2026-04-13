import { describe, it, expect, vi, beforeEach } from "vitest";
import { renderHook, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { useReadingStats } from "./useReadingStats";
import * as ipc from "../../ipc/stats";

vi.mock("../../ipc/stats");

function wrapper() {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return ({ children }: { children: React.ReactNode }) => (
    <QueryClientProvider client={qc}>{children}</QueryClientProvider>
  );
}

describe("useReadingStats", () => {
  beforeEach(() => vi.clearAllMocks());

  it("fetches with today", async () => {
    vi.mocked(ipc.getReadingStats).mockResolvedValue({ totalSeconds: 60, daysRead: 1, last7: [] });
    const { result } = renderHook(() => useReadingStats("2026-04-13"), { wrapper: wrapper() });
    await waitFor(() => expect(result.current.data?.totalSeconds).toBe(60));
    expect(ipc.getReadingStats).toHaveBeenCalledWith("2026-04-13");
  });
});
