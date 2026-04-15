import { describe, it, expect, vi } from "vitest";
import { render, screen, fireEvent } from "@testing-library/react";
import { TypographyControls } from "./TypographyControls";

const defaults = {
  fontFamily: "serif" as const,
  fontSize: 18,
  notesFontSize: 14,
  lineHeight: 1.6,
  margin: 48,
  justify: true,
  cjkSpacing: true,
  theme: "light" as const,
};

describe("TypographyControls", () => {
  it("calls onChange with fontSize", () => {
    const onChange = vi.fn();
    render(<TypographyControls settings={defaults} onChange={onChange} />);
    fireEvent.change(screen.getByLabelText(/epub font size/i), { target: { value: "22" } });
    expect(onChange).toHaveBeenCalledWith("fontSize", "22");
  });

  it("calls onChange with notesFontSize", () => {
    const onChange = vi.fn();
    render(<TypographyControls settings={defaults} onChange={onChange} />);
    fireEvent.change(screen.getByLabelText(/notes font size/i), { target: { value: "16" } });
    expect(onChange).toHaveBeenCalledWith("notesFontSize", "16");
  });

  it("does not show advanced reader controls that are not in the reference settings dialog", () => {
    const onChange = vi.fn();
    render(<TypographyControls settings={defaults} onChange={onChange} />);
    expect(screen.queryByLabelText(/font family/i)).not.toBeInTheDocument();
    expect(screen.queryByLabelText(/line height/i)).not.toBeInTheDocument();
    expect(screen.queryByLabelText(/^margin/i)).not.toBeInTheDocument();
    expect(screen.queryByLabelText(/justify/i)).not.toBeInTheDocument();
  });
});
