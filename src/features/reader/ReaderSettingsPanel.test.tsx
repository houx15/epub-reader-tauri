import { describe, it, expect, vi } from "vitest";
import { render, screen, fireEvent } from "@testing-library/react";
import { ReaderSettingsPanel } from "./ReaderSettingsPanel";

const defaults = {
  fontFamily: "serif" as const,
  fontSize: 18,
  lineHeight: 1.6,
  margin: 48,
  justify: true,
  cjkSpacing: true,
  theme: "light" as const,
};

describe("ReaderSettingsPanel", () => {
  it("renders typography and theme controls", () => {
    render(<ReaderSettingsPanel settings={defaults} onChange={() => {}} onClose={() => {}} />);
    expect(screen.getByLabelText(/font size/i)).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /sepia/i })).toBeInTheDocument();
  });

  it("theme button forwards as string", () => {
    const onChange = vi.fn();
    render(<ReaderSettingsPanel settings={defaults} onChange={onChange} onClose={() => {}} />);
    fireEvent.click(screen.getByRole("button", { name: /dark/i }));
    expect(onChange).toHaveBeenCalledWith("theme", "dark");
  });

  it("close button fires onClose", () => {
    const onClose = vi.fn();
    render(<ReaderSettingsPanel settings={defaults} onChange={() => {}} onClose={onClose} />);
    fireEvent.click(screen.getByRole("button", { name: /close/i }));
    expect(onClose).toHaveBeenCalled();
  });
});
