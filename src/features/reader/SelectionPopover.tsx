import type { HighlightColor } from "../../ipc/types";

interface Selection {
  text: string;
  location: string;
}

interface Props {
  selection: Selection | null;
  onHighlight: (color: HighlightColor) => void;
  onAddNote: () => void;
  onDismiss: () => void;
}

const COLORS: HighlightColor[] = [
  "yellow",
  "green",
  "blue",
  "pink",
  "underline",
];

export function SelectionPopover({ selection, onHighlight, onAddNote }: Props) {
  if (!selection) return null;
  return (
    <div
      role="toolbar"
      aria-label="selection actions"
      className="selection-popover"
    >
      {COLORS.map((c) => (
        <button
          key={c}
          type="button"
          aria-label={c}
          onClick={() => onHighlight(c)}
          className={`selection-popover__swatch selection-popover__swatch--${c}`}
        />
      ))}
      <button type="button" onClick={onAddNote}>
        Add note
      </button>
    </div>
  );
}
