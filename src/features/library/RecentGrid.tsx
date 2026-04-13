import type { BookSummary } from "../../ipc/types";
import { BookCard } from "./BookCard";

interface Props {
  books: BookSummary[];
  onOpen: (id: string) => void;
}

export function RecentGrid({ books, onOpen }: Props) {
  if (books.length === 0) {
    return (
      <div style={{ padding: 48, textAlign: "center", color: "#888" }}>
        No books yet. Click "Open a book" to begin.
      </div>
    );
  }
  return (
    <div
      style={{
        display: "grid",
        gridTemplateColumns: "repeat(auto-fill, minmax(200px, 1fr))",
        gap: 16,
        padding: 24,
      }}
    >
      {books.map((b) => (
        <BookCard key={b.id} summary={b} onOpen={onOpen} />
      ))}
    </div>
  );
}
