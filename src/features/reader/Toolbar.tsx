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
      <div className="reader-toolbar__actions">
        {onToggleNotebook ? (
          <button
            type="button"
            className="reader-toolbar__action reader-toolbar__action--notebook"
            onClick={onToggleNotebook}
            aria-label="Notebook"
            title="Notebook"
          >
            <span className="reader-toolbar__action-label reader-toolbar__action-label--wide">
              Notebook
            </span>
            <span className="reader-toolbar__action-label reader-toolbar__action-label--narrow">
              Note
            </span>
          </button>
        ) : null}
        {onToggleSettings ? (
          <button
            type="button"
            className="reader-toolbar__action reader-toolbar__action--settings"
            onClick={onToggleSettings}
            aria-label="Settings"
            title="Settings"
          >
            <span className="reader-toolbar__action-label reader-toolbar__action-label--wide">
              Settings
            </span>
            <span className="reader-toolbar__action-label reader-toolbar__action-label--narrow">
              Prefs
            </span>
          </button>
        ) : null}
      </div>
    </header>
  );
}
