interface StatusBarProps {
  progress: number;
}

export function StatusBar({ progress }: StatusBarProps) {
  const pct = Math.round(Math.max(0, Math.min(1, progress)) * 100);
  return (
    <footer className="reader-statusbar" aria-label="Reading progress">
      <span>{pct}%</span>
    </footer>
  );
}
