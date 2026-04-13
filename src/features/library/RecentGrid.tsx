import type { BookSummary } from "../../ipc/types";
import { BookCard } from "./BookCard";

interface Props {
  books: BookSummary[];
  onOpen: (id: string) => void;
}

export function RecentGrid({ books, onOpen }: Props) {
  if (books.length === 0) {
    return (
      <div className="recent-grid__empty">
        <h2>No books yet</h2>
        <p>Open an EPUB to begin reading.</p>
      </div>
    );
  }
  return (
    <section className="recent-grid" aria-label="Recent books">
      {books.map((b) => (
        <BookCard key={b.id} summary={b} onOpen={onOpen} />
      ))}
    </section>
  );
}
