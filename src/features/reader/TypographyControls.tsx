import type { Settings } from "../../ipc/types";

interface Props {
  settings: Settings;
  onChange: (field: keyof Settings, value: string) => void;
}

export function TypographyControls({ settings, onChange }: Props) {
  return (
    <div className="typography-controls">
      <div className="setting-group">
        <label htmlFor="reader-font-size">EPUB Font Size: {settings.fontSize}px</label>
        <input
          id="reader-font-size"
          className="slider"
          type="range"
          min={12}
          max={24}
          step={1}
          value={settings.fontSize}
          onChange={(e) => onChange("fontSize", e.target.value)}
        />
      </div>
      <div className="setting-group">
        <label htmlFor="reader-notes-font-size">Notes Font Size: {settings.notesFontSize}px</label>
        <input
          id="reader-notes-font-size"
          className="slider"
          type="range"
          min={10}
          max={20}
          step={1}
          value={settings.notesFontSize}
          onChange={(e) => onChange("notesFontSize", e.target.value)}
        />
      </div>
    </div>
  );
}
