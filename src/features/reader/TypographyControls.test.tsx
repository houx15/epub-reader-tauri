import { describe, it, expect, vi } from "vitest";
import { render, screen, fireEvent } from "@testing-library/react";
import { TypographyControls } from "./TypographyControls";

const defaults = {
  fontFamily: "serif" as const,
  fontSize: 18,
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
    fireEvent.change(screen.getByLabelText(/font size/i), { target: { value: "22" } });
    expect(onChange).toHaveBeenCalledWith("fontSize", "22");
  });

  it("calls onChange with fontFamily", () => {
    const onChange = vi.fn();
    render(<TypographyControls settings={defaults} onChange={onChange} />);
    fireEvent.change(screen.getByLabelText(/font family/i), { target: { value: "sans" } });
    expect(onChange).toHaveBeenCalledWith("fontFamily", "sans");
  });

  it("calls onChange with lineHeight, margin, justify, cjkSpacing", () => {
    const onChange = vi.fn();
    render(<TypographyControls settings={defaults} onChange={onChange} />);
    fireEvent.change(screen.getByLabelText(/line height/i), { target: { value: "1.8" } });
    fireEvent.change(screen.getByLabelText(/margin/i), { target: { value: "60" } });
    fireEvent.click(screen.getByLabelText(/justify/i));
    fireEvent.click(screen.getByLabelText(/cjk spacing/i));
    expect(onChange).toHaveBeenCalledWith("lineHeight", "1.8");
    expect(onChange).toHaveBeenCalledWith("margin", "60");
    expect(onChange).toHaveBeenCalledWith("justify", "false");
    expect(onChange).toHaveBeenCalledWith("cjkSpacing", "false");
  });
});
