interface Props {
  theme: "light" | "sepia" | "dark";
  onChange: (theme: "light" | "sepia" | "dark") => void;
}

const OPTIONS: Array<Props["theme"]> = ["light", "sepia", "dark"];

export function ThemeControls({ theme, onChange }: Props) {
  return (
    <div className="theme-controls" role="group" aria-label="Theme">
      {OPTIONS.map((t) => (
        <button
          key={t}
          type="button"
          aria-pressed={theme === t}
          onClick={() => onChange(t)}
        >
          {t[0].toUpperCase() + t.slice(1)}
        </button>
      ))}
    </div>
  );
}
