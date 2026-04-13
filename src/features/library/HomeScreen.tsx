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
    <div className="home-screen">
      <header className="home-screen__header">
        <div>
          <p className="home-screen__eyebrow">Stage 1 Reader</p>
          <h1>Library</h1>
        </div>
        <button type="button" onClick={handleImport} className="button button--primary">
          Open a book
        </button>
      </header>
      <main className="home-screen__main">
        <StatsWidget today={today} />
        {isLoading ? (
          <div className="home-screen__state">Loading library…</div>
        ) : (
          <RecentGrid books={books} onOpen={(id) => navigate(`/reader/${id}`)} />
        )}
      </main>
    </div>
  );
}
