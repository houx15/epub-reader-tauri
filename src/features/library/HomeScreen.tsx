import { useNavigate } from "react-router-dom";
import { RecentGrid } from "./RecentGrid";
import { useRecentBooks } from "./useRecentBooks";
import { useImportBook } from "./useImportBook";
import { StatsWidget } from "./StatsWidget";

export function HomeScreen() {
  const navigate = useNavigate();
  const { data: books = [], isLoading } = useRecentBooks();
  const { pickAndImport } = useImportBook();
  const today = new Date().toISOString().slice(0, 10);

  const handleImport = async () => {
    const id = await pickAndImport();
    if (id) navigate(`/reader/${id}`);
  };

  return (
    <div style={{ minHeight: "100vh" }}>
      <header
        style={{
          display: "flex",
          alignItems: "center",
          justifyContent: "space-between",
          padding: "16px 24px",
          borderBottom: "1px solid #eee",
        }}
      >
        <h1 style={{ margin: 0, fontSize: 18 }}>Epub Reader</h1>
        <button type="button" onClick={handleImport} style={{ padding: "8px 14px" }}>
          Open a book
        </button>
      </header>
      <StatsWidget today={today} />
      {isLoading ? (
        <div style={{ padding: 24 }}>Loading…</div>
      ) : (
        <RecentGrid books={books} onOpen={(id) => navigate(`/reader/${id}`)} />
      )}
    </div>
  );
}
