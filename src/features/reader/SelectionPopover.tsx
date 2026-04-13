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
      style={{
        position: "absolute",
        top: 60,
        left: "50%",
        transform: "translateX(-50%)",
        display: "flex",
        gap: 8,
        padding: 8,
        background: "#fff",
        border: "1px solid #ddd",
        borderRadius: 6,
        boxShadow: "0 4px 12px rgba(0,0,0,0.08)",
        zIndex: 10,
      }}
    >
      {COLORS.map((c) => (
        <button
          key={c}
          type="button"
          aria-label={c}
          onClick={() => onHighlight(c)}
          style={{
            width: 28,
            height: 28,
            borderRadius: "50%",
            border: "1px solid #ccc",
            background: colorSwatch(c),
            cursor: "pointer",
          }}
        />
      ))}
      <button type="button" onClick={onAddNote}>
        Add note
      </button>
    </div>
  );
}

function colorSwatch(c: HighlightColor): string {
  switch (c) {
    case "yellow":
      return "#fff59d";
    case "green":
      return "#c8e6c9";
    case "blue":
      return "#bbdefb";
    case "pink":
      return "#f8bbd0";
    case "underline":
      return "repeating-linear-gradient(90deg, #000 0 4px, transparent 4px 8px)";
  }
}
