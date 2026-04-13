import { describe, it, expect, vi } from "vitest";
import { renderHook, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import type { ReactNode } from "react";

vi.mock("../../ipc/notes", () => ({
  listNotes: vi.fn().mockResolvedValue([
    {
      id: "n1",
      bookId: "b",
      contentJson: "{}",
      contentMd: "hello",
      createdAt: 0,
      updatedAt: 0,
    },
  ]),
  upsertNote: vi.fn(),
  deleteNote: vi.fn(),
}));

import { useNotes } from "./useNotes";

function wrapper({ children }: { children: ReactNode }) {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return <QueryClientProvider client={qc}>{children}</QueryClientProvider>;
}

describe("useNotes", () => {
  it("lists notes for a book", async () => {
    const { result } = renderHook(() => useNotes("b"), { wrapper });
    await waitFor(() => expect(result.current.data).toBeDefined());
    expect(result.current.data).toHaveLength(1);
    expect(result.current.data![0].contentMd).toBe("hello");
  });
});
