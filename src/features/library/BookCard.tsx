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
      style={{
        display: "flex",
        flexDirection: "column",
        gap: 8,
        padding: 12,
        border: "1px solid #ddd",
        borderRadius: 8,
        background: "#fff",
        cursor: "pointer",
        textAlign: "left",
        width: 200,
      }}
    >
      <div
        style={{
          aspectRatio: "2/3",
          background: summary.coverPath
            ? `url(${summary.coverPath}) center/cover`
            : "#eee",
          borderRadius: 4,
        }}
      />
      <div style={{ fontWeight: 600, lineHeight: 1.2 }}>{summary.title}</div>
      {summary.author && (
        <div style={{ fontSize: 12, color: "#666" }}>{summary.author}</div>
      )}
      <div style={{ fontSize: 12, color: "#999" }}>{pct}%</div>
    </button>
  );
}
