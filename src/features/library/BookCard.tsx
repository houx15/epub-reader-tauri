import type { BookSummary } from "../../ipc/types";

interface Props {
  summary: BookSummary;
  onOpen: (id: string) => void;
}

export function BookCard({ summary, onOpen }: Props) {
  const pct = Math.round(summary.progress * 100);
  return (
    <button
      type="button"
      onClick={() => onOpen(summary.id)}
      className="book-card"
    >
      <div
        className="book-card__cover"
        style={
          summary.coverPath
            ? { backgroundImage: `url(${summary.coverPath})` }
            : undefined
        }
      />
      <div className="book-card__title">{summary.title}</div>
      {summary.author ? (
        <div className="book-card__author">{summary.author}</div>
      ) : null}
      <div className="book-card__progress">{pct}% read</div>
    </button>
  );
}
