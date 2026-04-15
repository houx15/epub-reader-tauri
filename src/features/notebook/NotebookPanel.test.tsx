import { describe, it, expect, vi } from "vitest";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";

const listHighlightsMock = vi.fn().mockResolvedValue([
  {
    id: "h1",
    bookId: "b",
    location: "epubcfi(/6/2)",
    text: "A carefully marked passage from the book.",
    color: "yellow",
    noteId: "n1",
    createdAt: 1_700_000_000_000,
    updatedAt: 1_700_000_000_000,
  },
  {
    id: "h2",
    bookId: "b",
    location: "epubcfi(/6/4)",
    text: "A second passage waiting for a note.",
    color: "blue",
    noteId: null,
    createdAt: 1_700_000_100_000,
    updatedAt: 1_700_000_100_000,
  },
]);
const updateHighlightMock = vi.fn().mockResolvedValue({
  id: "h2",
  bookId: "b",
  location: "epubcfi(/6/4)",
  text: "A second passage waiting for a note.",
  color: "blue",
  noteId: "n2",
  createdAt: 1_700_000_100_000,
  updatedAt: 1_700_000_200_000,
});
const deleteHighlightMock = vi.fn().mockResolvedValue(undefined);

vi.mock("../../ipc/highlights", () => ({
  listHighlights: () => listHighlightsMock(),
  createHighlight: vi.fn(),
  updateHighlight: (id: string, patch: unknown) =>
    updateHighlightMock(id, patch),
  deleteHighlight: (id: string) => deleteHighlightMock(id),
}));

const upsertNoteMock = vi.fn().mockResolvedValue({
  id: "n2",
  bookId: "b",
  contentJson: "{}",
  contentMd: "fresh annotation",
  createdAt: 0,
  updatedAt: 1,
});

vi.mock("../../ipc/notes", () => ({
  listNotes: vi.fn().mockResolvedValue([
    {
      id: "n1",
      bookId: "b",
      contentJson: "{}",
      contentMd: "first note",
      createdAt: 0,
      updatedAt: 0,
    },
  ]),
  upsertNote: (input: unknown) => upsertNoteMock(input),
  deleteNote: vi.fn().mockResolvedValue(undefined),
  exportNotesMarkdown: vi.fn().mockResolvedValue("first note"),
}));

import { NotebookPanel } from "./NotebookPanel";

function renderPanel(
  props?: Partial<React.ComponentProps<typeof NotebookPanel>>,
) {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={qc}>
      <NotebookPanel bookId="b" onClose={() => {}} {...props} />
    </QueryClientProvider>,
  );
}

describe("NotebookPanel", () => {
  it("lists highlight entries like the reference notebook", async () => {
    renderPanel();
    await waitFor(() =>
      expect(
        screen.getByText(/a carefully marked passage/i),
      ).toBeInTheDocument(),
    );
    expect(screen.getByRole("complementary", { name: /notebook/i })).toHaveClass(
      "notebook-panel",
    );
    expect(screen.getByText("笔记本")).toBeInTheDocument();
    expect(screen.getByText(/2 条高亮/)).toBeInTheDocument();
    expect(screen.getByDisplayValue("first note")).toBeInTheDocument();
  });

  it("has a reference-style export action without import clutter", async () => {
    renderPanel();
    await waitFor(() => screen.getByText(/a carefully marked passage/i));
    expect(screen.getByRole("button", { name: /export/i })).toBeInTheDocument();
    expect(
      screen.queryByRole("button", { name: /import/i }),
    ).not.toBeInTheDocument();
  });

  it("calls onClose when close clicked", async () => {
    const onClose = vi.fn();
    renderPanel({ onClose });
    await waitFor(() => screen.getByText(/a carefully marked passage/i));
    await userEvent.click(screen.getByRole("button", { name: /close/i }));
    expect(onClose).toHaveBeenCalled();
  });

  it("creates and links a note when annotating a highlight without one", async () => {
    renderPanel();
    await waitFor(() => screen.getByText(/a second passage/i));

    const emptyAnnotation = screen.getByLabelText(
      /note for a second passage waiting for a note/i,
    );
    await userEvent.type(emptyAnnotation, "fresh annotation");
    emptyAnnotation.blur();

    await waitFor(() => {
      expect(upsertNoteMock).toHaveBeenCalledWith({
        bookId: "b",
        contentJson: "{}",
        contentMd: "fresh annotation",
      });
    });
    expect(updateHighlightMock).toHaveBeenCalledWith("h2", {
      noteId: { op: "set", value: "n2" },
    });
  });
});
