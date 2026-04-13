import { describe, it, expect, vi } from "vitest";
import { renderHook, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";

vi.mock("../../ipc/highlights", () => ({
  listHighlights: vi.fn().mockResolvedValue([
    {
      id: "h1",
      bookId: "b",
      location: "loc",
      text: "t",
      color: "yellow",
      noteId: null,
      createdAt: 0,
      updatedAt: 0,
    },
  ]),
  createHighlight: vi.fn(),
  updateHighlight: vi.fn(),
  deleteHighlight: vi.fn(),
}));

import { useHighlights } from "./useHighlights";

function wrapper({ children }: { children: React.ReactNode }) {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return <QueryClientProvider client={qc}>{children}</QueryClientProvider>;
}

describe("useHighlights", () => {
  it("lists highlights for a book", async () => {
    const { result } = renderHook(() => useHighlights("b"), { wrapper });
    await waitFor(() => expect(result.current.data).toBeDefined());
    expect(result.current.data).toHaveLength(1);
  });
});
