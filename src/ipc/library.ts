import { call } from "./invoke";
import type { Book, BookSummary, OpenedBook } from "./types";

export const listRecent = (limit: number) =>
  call<BookSummary[]>("list_recent_books", { limit });

export const importBook = (path: string) =>
  call<Book>("import_book", { path });

export const openBook = (id: string) =>
  call<OpenedBook>("open_book", { id });

export const deleteBook = (id: string) =>
  call<void>("delete_book", { id });

export const rescanBook = (id: string) =>
  call<Book>("rescan_book", { id });
