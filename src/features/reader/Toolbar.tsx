interface ToolbarProps {
  title: string;
  author: string | null;
  onBack: () => void;
}

export function Toolbar({ title, author, onBack }: ToolbarProps) {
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
    </header>
  );
}
