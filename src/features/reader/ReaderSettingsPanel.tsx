import type { Settings } from "../../ipc/types";
import { TypographyControls } from "./TypographyControls";
import { ThemeControls } from "./ThemeControls";

interface Props {
  settings: Settings;
  onChange: (field: keyof Settings, value: string) => void;
  onClose: () => void;
}

export function ReaderSettingsPanel({ settings, onChange, onClose }: Props) {
  return (
    <aside className="reader-settings-panel">
      <header>
        <h3>Reading settings</h3>
        <button type="button" onClick={onClose} aria-label="Close">
          ×
        </button>
      </header>
      <TypographyControls settings={settings} onChange={onChange} />
      <ThemeControls
        theme={settings.theme}
        onChange={(t) => onChange("theme", t)}
      />
    </aside>
  );
}
