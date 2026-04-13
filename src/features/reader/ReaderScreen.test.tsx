import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { render, screen, waitFor } from "@testing-library/react";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { describe, expect, it, vi } from "vitest";

vi.mock("./FoliateView", () => ({
  FoliateView: () => <div data-testid="foliate">foliate stub</div>,
}));

vi.mock("../../ipc/library", () => ({
  openBook: vi.fn(async (id: string) => ({
    book: {
      id,
      filePath: "/tmp/book.epub",
      fileHash: "hash",
      format: "epub",
      title: "Test Title",
      author: "Test Author",
      coverPath: null,
      addedAt: 0,
      lastOpenedAt: null,
    },
    position: { bookId: id, location: "loc-0", progress: 0.42, updatedAt: 0 },
  })),
}));

vi.mock("../../ipc/files", () => ({
  readBookBytes: vi.fn(async () => new Uint8Array([1, 2, 3])),
}));

vi.mock("../../ipc/reading", () => ({
  savePosition: vi.fn(() => Promise.resolve()),
  logReadingTime: vi.fn(() => Promise.resolve()),
  getPosition: vi.fn(() => Promise.resolve(null)),
}));

import { ReaderScreen } from "./ReaderScreen";

function renderAt(path: string) {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  return render(
    <QueryClientProvider client={client}>
      <MemoryRouter initialEntries={[path]}>
        <Routes>
          <Route path="/reader/:id" element={<ReaderScreen />} />
        </Routes>
      </MemoryRouter>
    </QueryClientProvider>,
  );
}

describe("ReaderScreen", () => {
  it("renders foliate, title, and initial progress", async () => {
    renderAt("/reader/b1");

    await waitFor(() => {
      expect(screen.getByTestId("foliate")).toBeInTheDocument();
    });

    expect(screen.getByText("Test Title")).toBeInTheDocument();
    expect(screen.getByText("42%")).toBeInTheDocument();
  });
});
