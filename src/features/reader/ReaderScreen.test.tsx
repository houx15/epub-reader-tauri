import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { beforeEach, describe, expect, it, vi } from "vitest";

const foliateState: { lastOnController: ((c: unknown) => void) | null } = {
  lastOnController: null,
};

vi.mock("./FoliateView", () => ({
  FoliateView: (props: {
    onController?: (c: unknown) => void;
  }) => {
    foliateState.lastOnController = props.onController ?? null;
    return <div data-testid="foliate">foliate stub</div>;
  },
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

import { openBook } from "../../ipc/library";
import { ReaderScreen } from "./ReaderScreen";

function renderAt(path: string) {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  return render(
    <QueryClientProvider client={client}>
      <MemoryRouter initialEntries={[path]}>
        <Routes>
          <Route path="/" element={<div>home</div>} />
          <Route path="/reader/:id" element={<ReaderScreen />} />
        </Routes>
      </MemoryRouter>
    </QueryClientProvider>,
  );
}

describe("ReaderScreen", () => {
  beforeEach(() => {
    foliateState.lastOnController = null;
  });

  it("renders foliate, title, and initial progress", async () => {
    renderAt("/reader/b1");

    await waitFor(() => {
      expect(screen.getByTestId("foliate")).toBeInTheDocument();
    });

    expect(screen.getByText("Test Title")).toBeInTheDocument();
    expect(screen.getByText("42%")).toBeInTheDocument();
  });

  it("renders Loading while the query is pending", async () => {
    const mockedOpen = vi.mocked(openBook);
    const original = mockedOpen.getMockImplementation();
    mockedOpen.mockImplementationOnce(
      () => new Promise(() => {}) as unknown as ReturnType<typeof openBook>,
    );

    renderAt("/reader/b1");

    expect(screen.getByText(/Loading/)).toBeInTheDocument();

    if (original) mockedOpen.mockImplementation(original);
  });

  it("renders error fallback when the query rejects", async () => {
    const mockedOpen = vi.mocked(openBook);
    const original = mockedOpen.getMockImplementation();
    mockedOpen.mockImplementationOnce(() => Promise.reject(new Error("boom")));

    renderAt("/reader/b1");

    await waitFor(() => {
      expect(screen.getByText(/Failed to open book/)).toBeInTheDocument();
    });

    if (original) mockedOpen.mockImplementation(original);
  });

  it("navigates to home when Back button is clicked", async () => {
    renderAt("/reader/b1");

    await waitFor(() => {
      expect(screen.getByTestId("foliate")).toBeInTheDocument();
    });

    fireEvent.click(screen.getByRole("button", { name: /back/i }));

    await waitFor(() => {
      expect(screen.getByText("home")).toBeInTheDocument();
    });
  });

  it("wires controller through onController and keyboard nav", async () => {
    renderAt("/reader/b1");

    await waitFor(() => {
      expect(screen.getByTestId("foliate")).toBeInTheDocument();
    });

    expect(foliateState.lastOnController).toBeTruthy();

    const nextPage = vi.fn();
    const prevPage = vi.fn();
    foliateState.lastOnController?.({ nextPage, prevPage });

    fireEvent.keyDown(window, { key: "ArrowRight" });
    expect(nextPage).toHaveBeenCalledTimes(1);

    fireEvent.keyDown(window, { key: "ArrowLeft" });
    expect(prevPage).toHaveBeenCalledTimes(1);
  });
});
