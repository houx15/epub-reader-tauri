interface ToolbarProps {
  title: string;
  author: string | null;
  onBack: () => void;
  onToggleNotebook?: () => void;
  onToggleSettings?: () => void;
}

export function Toolbar({
  title,
  author,
  onBack,
  onToggleNotebook,
  onToggleSettings,
}: ToolbarProps) {
  return (
    <header className="reader-toolbar">
      <button type="button" onClick={onBack} aria-label="Back">
        Back
      </button>
      <div className="reader-toolbar__meta">
        <div className="reader-toolbar__title">{title}</div>
        {author ? (
          <div className="reader-toolbar__author">{author}</div>
        ) : null}
      </div>
      {onToggleNotebook ? (
        <button
          type="button"
          onClick={onToggleNotebook}
          aria-label="Notebook"
        >
          Notebook
        </button>
      ) : null}
      {onToggleSettings ? (
        <button
          type="button"
          onClick={onToggleSettings}
          aria-label="Settings"
        >
          ⚙
        </button>
      ) : null}
    </header>
  );
}
