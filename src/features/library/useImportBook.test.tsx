import { describe, it, expect, vi } from "vitest";
import { renderHook, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act } from "react";

vi.mock("../../ipc/files", () => ({
  pickBookFile: vi.fn().mockResolvedValue("/tmp/a.epub"),
}));
vi.mock("../../ipc/library", () => ({
  importBook: vi.fn().mockResolvedValue({ id: "xyz", title: "A" }),
}));

import { useImportBook } from "./useImportBook";

function wrapper({ children }: { children: React.ReactNode }) {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return <QueryClientProvider client={qc}>{children}</QueryClientProvider>;
}

describe("useImportBook", () => {
  it("picks then imports and returns book id", async () => {
    const { result } = renderHook(() => useImportBook(), { wrapper });
    await waitFor(() => expect(result.current).toBeDefined());
    let id: string | null = null;
    await act(async () => {
      id = await result.current.pickAndImport();
    });
    expect(id).toBe("xyz");
  });
});
