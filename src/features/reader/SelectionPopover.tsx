import { useEffect, useRef } from "react";
import type { HighlightColor } from "../../ipc/types";

interface Selection {
  text: string;
  location: string;
  position?: { x: number; y: number };
}

interface Props {
  selection: Selection | null;
  onHighlight: (color: HighlightColor) => void;
  onUnderline: () => void;
  onAddNote: () => void;
  onDismiss: () => void;
}

export function SelectionPopover({
  selection,
  onHighlight,
  onUnderline,
  onAddNote,
  onDismiss,
}: Props) {
  const popoverRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!selection) return;

    const handleMouseDown = (event: MouseEvent) => {
      if (popoverRef.current?.contains(event.target as Node)) return;
      onDismiss();
    };
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") onDismiss();
    };

    document.addEventListener("mousedown", handleMouseDown);
    document.addEventListener("keydown", handleKeyDown);
    return () => {
      document.removeEventListener("mousedown", handleMouseDown);
      document.removeEventListener("keydown", handleKeyDown);
    };
  }, [onDismiss, selection]);

  if (!selection) return null;
  const position = selection.position ?? {
    x: Math.round(window.innerWidth / 2),
    y: 156,
  };
  const horizontalInset = Math.min(190, Math.max(120, window.innerWidth / 2 - 10));
  const safeX = Math.min(
    Math.max(position.x, horizontalInset),
    window.innerWidth - horizontalInset,
  );

  const handleCopy = async () => {
    await navigator.clipboard?.writeText(selection.text);
    onDismiss();
  };

  return (
    <div
      ref={popoverRef}
      role="toolbar"
      aria-label="selection actions"
      className="selection-popover"
      style={{ left: `${safeX}px`, top: `${Math.max(120, position.y)}px` }}
    >
      <div className="popover-arrow" aria-hidden="true" />
      <div className="popover-buttons">
        <button
          type="button"
          className="popover-button popover-button--highlight"
          title="Highlight with yellow"
          onClick={() => onHighlight("yellow")}
        >
          <span>Highlight</span>
        </button>
        <button
          type="button"
          className="popover-button popover-button--underline"
          title="Underline and add to notes"
          onClick={onUnderline}
        >
          <span>Underline</span>
        </button>
        <button
          type="button"
          className="popover-button"
          title="Add a note for this selection"
          onClick={onAddNote}
        >
          <span>Note</span>
        </button>
        <button
          type="button"
          className="popover-button"
          title="Copy selected text"
          onClick={handleCopy}
        >
          <span>Copy</span>
        </button>
      </div>
    </div>
  );
}
