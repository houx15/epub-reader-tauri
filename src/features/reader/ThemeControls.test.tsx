import { describe, it, expect, vi } from "vitest";
import { render, screen, fireEvent } from "@testing-library/react";
import { ThemeControls } from "./ThemeControls";

describe("ThemeControls", () => {
  it("renders three options and calls onChange", () => {
    const onChange = vi.fn();
    render(<ThemeControls theme="light" onChange={onChange} />);
    fireEvent.click(screen.getByRole("button", { name: /system/i }));
    expect(onChange).toHaveBeenCalledWith("system");
  });

  it("marks current theme as active", () => {
    render(<ThemeControls theme="dark" onChange={() => {}} />);
    expect(screen.getByRole("button", { name: /dark/i })).toHaveAttribute("aria-pressed", "true");
    expect(screen.getByRole("button", { name: /light/i })).toHaveAttribute("aria-pressed", "false");
  });
});
