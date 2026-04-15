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

export type HighlightColor = "yellow" | "green" | "blue" | "pink" | "underline";

export interface Highlight {
  id: string;
  bookId: string;
  location: string;
  text: string;
  color: HighlightColor;
  noteId: string | null;
  createdAt: number;
  updatedAt: number;
}

export interface NewHighlight {
  bookId: string;
  location: string;
  text: string;
  color: HighlightColor;
  noteId?: string | null;
}

// Rust's NoteIdUpdate enum uses #[serde(rename_all = "camelCase")], so
// the tag values are lowercase. Keep these in sync with Rust.
export type NoteIdUpdate =
  | { op: "set"; value: string }
  | { op: "clear" };

export interface HighlightPatch {
  color?: HighlightColor;
  noteId?: NoteIdUpdate;
}

export interface Note {
  id: string;
  bookId: string;
  contentJson: string;
  contentMd: string;
  createdAt: number;
  updatedAt: number;
}

export interface NoteInput {
  id?: string;
  bookId: string;
  contentJson: string;
  contentMd: string;
}

export interface Settings {
  fontFamily: "serif" | "sans" | "system";
  fontSize: number;
  notesFontSize: number;
  lineHeight: number;
  margin: number;
  justify: boolean;
  cjkSpacing: boolean;
  theme: "light" | "dark" | "system";
}

export interface DaySeconds {
  day: string;
  seconds: number;
}

export interface ReadingStats {
  totalSeconds: number;
  daysRead: number;
  last7: DaySeconds[];
}
