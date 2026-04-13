export type BookFormat = "epub" | "pdf" | "txt";

export interface Book {
  id: string;
  filePath: string;
  fileHash: string;
  format: BookFormat;
  title: string;
  author: string | null;
  coverPath: string | null;
  addedAt: number;
  lastOpenedAt: number | null;
}

export interface BookSummary {
  id: string;
  title: string;
  author: string | null;
  coverPath: string | null;
  format: BookFormat;
  progress: number;
  lastOpenedAt: number | null;
}

export interface ReadingPosition {
  bookId: string;
  location: string;
  progress: number;
  updatedAt: number;
}

export interface OpenedBook {
  book: Book;
  position: ReadingPosition | null;
}
