import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act, fireEvent, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { Highlight } from "../../ipc/types";

const foliateState: {
  lastOnController: ((c: unknown) => void) | null;
  lastOnSelectionChanged:
    | ((sel: { text: string; location: string }) => void)
    | null;
  lastOnBookLoaded: (() => void) | null;
  lastOnReaderError: ((message: string) => void) | null;
  lastHighlights: unknown[] | null;
} = {
  lastOnController: null,
  lastOnSelectionChanged: null,
  lastOnBookLoaded: null,
  lastOnReaderError: null,
  lastHighlights: null,
};

vi.mock("./FoliateView", () => ({
  FoliateView: (props: {
    onBookLoaded?: () => void;
    onReaderError?: (message: string) => void;
    onController?: (c: unknown) => void;
    onSelectionChanged?: (sel: { text: string; location: string }) => void;
    highlights?: unknown[];
  }) => {
    foliateState.lastOnBookLoaded = props.onBookLoaded ?? null;
    foliateState.lastOnReaderError = props.onReaderError ?? null;
    foliateState.lastOnController = props.onController ?? null;
    foliateState.lastOnSelectionChanged = props.onSelectionChanged ?? null;
    foliateState.lastHighlights = props.highlights ?? null;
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

const setSettingMock = vi.fn(
  async (_bookId: string | null, _key: string, _value: string) => undefined,
);
vi.mock("../../ipc/settings", () => ({
  getSettings: vi.fn(async () => ({
    fontFamily: "serif",
    fontSize: 18,
    notesFontSize: 14,
    lineHeight: 1.5,
    margin: 16,
    justify: true,
    cjkSpacing: false,
    theme: "light",
  })),
  setSetting: (bookId: string | null, key: string, value: string) =>
    setSettingMock(bookId, key, value),
}));

const createHighlightMock = vi.fn(async (input: unknown) => ({
  id: "h-new",
  bookId: "b1",
  location: "loc",
  text: "hello",
  color: "yellow",
  noteId: null,
  createdAt: 0,
  updatedAt: 0,
  ...((input as object) ?? {}),
}));

let listHighlightsMock = vi.fn<() => Promise<Highlight[]>>(async () => []);

vi.mock("../../ipc/highlights", () => ({
  listHighlights: () => listHighlightsMock(),
  createHighlight: (input: unknown) => createHighlightMock(input),
  updateHighlight: vi.fn(),
  deleteHighlight: vi.fn(),
}));

vi.mock("../../ipc/notes", () => ({
  listNotes: vi.fn(async () => []),
  upsertNote: vi.fn(async (input: unknown) => ({
    id: "n-new",
    bookId: "b1",
    contentJson: "{}",
    contentMd: "",
    createdAt: 0,
    updatedAt: 0,
    ...((input as object) ?? {}),
  })),
  deleteNote: vi.fn(async () => undefined),
  exportNotesMarkdown: vi.fn(async () => ""),
  importNotesMarkdown: vi.fn(async () => []),
}));

// Stub NoteEditor so NotebookPanel doesn't pull in Tiptap when rendered
vi.mock("../notebook/NoteEditor", () => ({
  NoteEditor: ({ initialMarkdown }: { initialMarkdown: string }) => (
    <div data-testid="editor-stub">{initialMarkdown}</div>
  ),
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
    foliateState.lastOnBookLoaded = null;
    foliateState.lastOnReaderError = null;
    foliateState.lastOnController = null;
    foliateState.lastOnSelectionChanged = null;
    foliateState.lastHighlights = null;
    createHighlightMock.mockClear();
    listHighlightsMock = vi.fn<() => Promise<Highlight[]>>(async () => []);
    setSettingMock.mockClear();
  });

  it("renders foliate, title, and initial progress", async () => {
    renderAt("/reader/b1");

    await waitFor(() => {
      expect(screen.getByTestId("foliate")).toBeInTheDocument();
    });

    expect(screen.getByText("Test Title")).toBeInTheDocument();
    await waitFor(() => {
      expect(screen.getByText("42%")).toBeInTheDocument();
    });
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

  it("shows iframe reader errors reported by FoliateView", async () => {
    renderAt("/reader/b1");

    await waitFor(() => {
      expect(screen.getByTestId("foliate")).toBeInTheDocument();
    });

    act(() => {
      foliateState.lastOnReaderError?.(
        "UnsupportedTypeError: File type not supported",
      );
    });

    expect(
      screen.getByText(/UnsupportedTypeError: File type not supported/i),
    ).toBeInTheDocument();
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

  it("picking a color creates a highlight", async () => {
    renderAt("/reader/b1");

    await waitFor(() => {
      expect(screen.getByTestId("foliate")).toBeInTheDocument();
    });

    expect(foliateState.lastOnSelectionChanged).toBeTruthy();

    act(() => {
      foliateState.lastOnSelectionChanged?.({
        text: "hello",
        location: "loc",
      });
    });

    await userEvent.click(await screen.findByRole("button", { name: /^highlight$/i }));

    await waitFor(() => {
      expect(createHighlightMock).toHaveBeenCalledTimes(1);
    });
    expect(createHighlightMock).toHaveBeenCalledWith({
      bookId: "b1",
      location: "loc",
      text: "hello",
      color: "yellow",
    });
  });

  it("underlining a selection creates an underline annotation", async () => {
    renderAt("/reader/b1");

    await waitFor(() => {
      expect(screen.getByTestId("foliate")).toBeInTheDocument();
    });

    act(() => {
      foliateState.lastOnSelectionChanged?.({
        text: "underlined words",
        location: "epubcfi(/6/8)",
      });
    });

    await userEvent.click(await screen.findByRole("button", { name: /^underline$/i }));

    await waitFor(() => {
      expect(createHighlightMock).toHaveBeenCalledWith({
        bookId: "b1",
        location: "epubcfi(/6/8)",
        text: "underlined words",
        color: "underline",
      });
    });
  });

  it("dismisses the selection actions when the reader reports a cleared selection", async () => {
    renderAt("/reader/b1");

    await waitFor(() => {
      expect(screen.getByTestId("foliate")).toBeInTheDocument();
    });

    act(() => {
      foliateState.lastOnSelectionChanged?.({
        text: "hello",
        location: "epubcfi(/6/4)",
      });
    });

    expect(await screen.findByRole("toolbar", { name: /selection actions/i })).toBeInTheDocument();

    act(() => {
      foliateState.lastOnSelectionChanged?.({
        text: "",
        location: "",
      });
    });

    await waitFor(() => {
      expect(screen.queryByRole("toolbar", { name: /selection actions/i })).toBeNull();
    });
  });

  it("passes saved highlights to FoliateView for annotation drawing", async () => {
    listHighlightsMock = vi.fn<() => Promise<Highlight[]>>(async () => [
      {
        id: "h1",
        bookId: "b1",
        location: "epubcfi(/6/4)",
        text: "hello",
        color: "underline",
        noteId: null,
        createdAt: 0,
        updatedAt: 0,
      },
    ]);

    renderAt("/reader/b1");

    await waitFor(() => {
      expect(foliateState.lastHighlights).toEqual([
        expect.objectContaining({
          id: "h1",
          location: "epubcfi(/6/4)",
          color: "underline",
        }),
      ]);
    });
  });

  it("opens a newly created note in the notebook", async () => {
    renderAt("/reader/b1");

    await waitFor(() => {
      expect(screen.getByTestId("foliate")).toBeInTheDocument();
    });

    act(() => {
      foliateState.lastOnSelectionChanged?.({
        text: "hello",
        location: "epubcfi(/6/4)",
      });
    });

    await userEvent.click(await screen.findByRole("button", { name: /^note$/i }));

    expect(
      await screen.findByRole("complementary", { name: /notebook/i }),
    ).toBeInTheDocument();

    await waitFor(() => {
      expect(createHighlightMock).toHaveBeenCalledWith(
        expect.objectContaining({
          noteId: "n-new",
          location: "epubcfi(/6/4)",
        }),
      );
    });
    expect(await screen.findByText(/hello/i)).toBeInTheDocument();
    expect(screen.getByLabelText(/note for hello/i)).toBeInTheDocument();
  });

  it("notebook button toggles NotebookPanel visibility", async () => {
    renderAt("/reader/b1");

    await waitFor(() => {
      expect(screen.getByTestId("foliate")).toBeInTheDocument();
    });

    expect(screen.queryByRole("complementary", { name: /notebook/i })).toBeNull();

    await userEvent.click(screen.getByRole("button", { name: /notebook/i }));

    expect(
      await screen.findByRole("complementary", { name: /notebook/i }),
    ).toBeInTheDocument();
  });

  it("opens settings panel and applies theme change", async () => {
    renderAt("/reader/b1");

    await waitFor(() => {
      expect(screen.getByTestId("foliate")).toBeInTheDocument();
    });

    await userEvent.click(screen.getByRole("button", { name: /settings/i }));

    await userEvent.click(await screen.findByRole("tab", { name: /appearance/i }));
    const darkBtn = await screen.findByRole("button", { name: /^dark$/i });
    await userEvent.click(darkBtn);

    await waitFor(() => {
      expect(setSettingMock).toHaveBeenCalledWith("b1", "theme", "dark");
    });
  });
});
