import { describe, it, expect, vi } from "vitest";
import { renderHook, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";

vi.mock("../../ipc/library", () => ({
  listRecent: vi.fn().mockResolvedValue([
    { id: "a", title: "A", author: null, coverPath: null, format: "epub", progress: 0, lastOpenedAt: 1 },
  ]),
}));

import { useRecentBooks } from "./useRecentBooks";

function wrapper({ children }: { children: React.ReactNode }) {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return <QueryClientProvider client={qc}>{children}</QueryClientProvider>;
}

describe("useRecentBooks", () => {
  it("returns books from listRecent", async () => {
    const { result } = renderHook(() => useRecentBooks(), { wrapper });
    await waitFor(() => expect(result.current.data).toBeDefined());
    expect(result.current.data).toHaveLength(1);
    expect(result.current.data![0].title).toBe("A");
  });
});
