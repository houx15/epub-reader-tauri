import type { Settings } from "../../ipc/types";

interface Props {
  settings: Settings;
  onChange: (field: keyof Settings, value: string) => void;
}

export function TypographyControls({ settings, onChange }: Props) {
  return (
    <div className="typography-controls">
      <div className="setting-group">
        <label htmlFor="reader-font-family">Font family</label>
        <select
          id="reader-font-family"
          className="settings-select"
          value={settings.fontFamily}
          onChange={(e) => onChange("fontFamily", e.target.value)}
        >
          <option value="serif">Serif</option>
          <option value="sans">Sans</option>
          <option value="system">System</option>
        </select>
      </div>
      <div className="setting-group">
        <label htmlFor="reader-font-size">EPUB Font Size: {settings.fontSize}px</label>
        <input
          id="reader-font-size"
          className="slider"
          type="range"
          min={12}
          max={32}
          step={1}
          value={settings.fontSize}
          onChange={(e) => onChange("fontSize", e.target.value)}
        />
      </div>
      <div className="setting-group">
        <label htmlFor="reader-line-height">
          Line height: {settings.lineHeight.toFixed(1)}
        </label>
        <input
          id="reader-line-height"
          className="slider"
          type="range"
          min={1.2}
          max={2.2}
          step={0.1}
          value={settings.lineHeight}
          onChange={(e) => onChange("lineHeight", e.target.value)}
        />
      </div>
      <div className="setting-group">
        <label htmlFor="reader-margin">Margin: {settings.margin}px</label>
        <input
          id="reader-margin"
          className="slider"
          type="range"
          min={16}
          max={120}
          step={4}
          value={settings.margin}
          onChange={(e) => onChange("margin", e.target.value)}
        />
      </div>
      <div className="setting-group typography-controls__switches">
        <label>
          <input
            type="checkbox"
            checked={settings.justify}
            onChange={(e) =>
              onChange("justify", e.target.checked ? "true" : "false")
            }
          />
          Justify
        </label>
        <label>
          <input
            type="checkbox"
            checked={settings.cjkSpacing}
            onChange={(e) =>
              onChange("cjkSpacing", e.target.checked ? "true" : "false")
            }
          />
          CJK spacing
        </label>
      </div>
    </div>
  );
}
