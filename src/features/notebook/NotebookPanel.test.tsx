import { describe, it, expect, vi } from "vitest";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";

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
  upsertNote: vi.fn().mockResolvedValue({
    id: "n1",
    bookId: "b",
    contentJson: "{}",
    contentMd: "edited",
    createdAt: 0,
    updatedAt: 1,
  }),
  deleteNote: vi.fn().mockResolvedValue(undefined),
  exportNotesMarkdown: vi.fn().mockResolvedValue("first note"),
  importNotesMarkdown: vi.fn().mockResolvedValue([]),
}));
vi.mock("./NoteEditor", () => ({
  NoteEditor: ({ initialMarkdown }: { initialMarkdown: string }) => (
    <div data-testid="editor-stub">{initialMarkdown}</div>
  ),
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
  it("lists notes for the book", async () => {
    renderPanel();
    await waitFor(() =>
      expect(screen.getByText("first note")).toBeInTheDocument(),
    );
  });

  it("has export and import buttons", async () => {
    renderPanel();
    await waitFor(() => screen.getByText("first note"));
    expect(screen.getByRole("button", { name: /export/i })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /import/i })).toBeInTheDocument();
  });

  it("calls onClose when close clicked", async () => {
    const onClose = vi.fn();
    renderPanel({ onClose });
    await waitFor(() => screen.getByText("first note"));
    await userEvent.click(screen.getByRole("button", { name: /close/i }));
    expect(onClose).toHaveBeenCalled();
  });
});
