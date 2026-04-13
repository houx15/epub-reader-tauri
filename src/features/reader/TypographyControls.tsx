import type { Settings } from "../../ipc/types";

interface Props {
  settings: Settings;
  onChange: (field: keyof Settings, value: string) => void;
}

export function TypographyControls({ settings, onChange }: Props) {
  return (
    <div className="typography-controls">
      <label>
        Font family
        <select
          value={settings.fontFamily}
          onChange={(e) => onChange("fontFamily", e.target.value)}
        >
          <option value="serif">Serif</option>
          <option value="sans">Sans</option>
          <option value="system">System</option>
        </select>
      </label>
      <label>
        Font size
        <input
          type="range"
          min={12}
          max={32}
          step={1}
          value={settings.fontSize}
          onChange={(e) => onChange("fontSize", e.target.value)}
        />
      </label>
      <label>
        Line height
        <input
          type="range"
          min={1.2}
          max={2.2}
          step={0.1}
          value={settings.lineHeight}
          onChange={(e) => onChange("lineHeight", e.target.value)}
        />
      </label>
      <label>
        Margin
        <input
          type="range"
          min={16}
          max={120}
          step={4}
          value={settings.margin}
          onChange={(e) => onChange("margin", e.target.value)}
        />
      </label>
      <label>
        <input
          type="checkbox"
          checked={settings.justify}
          onChange={(e) => onChange("justify", e.target.checked ? "true" : "false")}
        />
        Justify
      </label>
      <label>
        <input
          type="checkbox"
          checked={settings.cjkSpacing}
          onChange={(e) => onChange("cjkSpacing", e.target.checked ? "true" : "false")}
        />
        CJK spacing
      </label>
    </div>
  );
}
