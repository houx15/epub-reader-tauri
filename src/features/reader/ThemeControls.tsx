interface Props {
  theme: "light" | "dark" | "system";
  onChange: (theme: "light" | "dark" | "system") => void;
}

const OPTIONS: Array<Props["theme"]> = ["light", "dark", "system"];

export function ThemeControls({ theme, onChange }: Props) {
  return (
    <div className="setting-group">
      <label>Theme</label>
      <div
        className="theme-selector theme-controls"
        role="group"
        aria-label="Theme"
      >
        {OPTIONS.map((t) => (
          <button
            key={t}
            type="button"
            aria-pressed={theme === t}
            onClick={() => onChange(t)}
            className={`theme-button ${theme === t ? "active" : ""}`}
          >
            <span>{t[0].toUpperCase() + t.slice(1)}</span>
          </button>
        ))}
      </div>
    </div>
  );
}
