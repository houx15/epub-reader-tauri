import { describe, it, expect, vi } from "vitest";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { MemoryRouter, Routes, Route } from "react-router-dom";

vi.mock("../../ipc/library", () => ({
  listRecent: vi.fn().mockResolvedValue([
    { id: "b1", title: "T", author: "A", coverPath: null, format: "epub", progress: 0, lastOpenedAt: null },
  ]),
  importBook: vi.fn(),
}));
vi.mock("../../ipc/files", () => ({
  pickBookFile: vi.fn().mockResolvedValue(null),
}));
vi.mock("../../ipc/stats", () => ({
  getReadingStats: vi
    .fn()
    .mockResolvedValue({ totalSeconds: 1800, daysRead: 3, last7: [] }),
}));

import { HomeScreen } from "./HomeScreen";

function renderHome() {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={qc}>
      <MemoryRouter initialEntries={["/"]}>
        <Routes>
          <Route path="/" element={<HomeScreen />} />
          <Route path="/reader/:id" element={<div>reader-page</div>} />
        </Routes>
      </MemoryRouter>
    </QueryClientProvider>
  );
}

describe("HomeScreen", () => {
  it("renders recent books from query", async () => {
    renderHome();
    await waitFor(() => expect(screen.getByText("T")).toBeInTheDocument());
  });

  it("has an Open a book button", () => {
    renderHome();
    expect(screen.getByRole("button", { name: /open a book/i })).toBeInTheDocument();
  });

  it("renders the stats widget totals", async () => {
    renderHome();
    expect(await screen.findByText(/30 min/i)).toBeInTheDocument();
    expect(screen.getByText(/3 days/i)).toBeInTheDocument();
  });

  it("navigates to reader when a card is clicked", async () => {
    renderHome();
    await waitFor(() => screen.getByText("T"));
    await userEvent.click(screen.getByText("T"));
    await waitFor(() => expect(screen.getByText("reader-page")).toBeInTheDocument());
  });
});
