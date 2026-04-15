import { describe, it, expect, vi } from "vitest";
import { render, screen, fireEvent } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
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
  it("matches the reference settings dialog structure", async () => {
    render(<ReaderSettingsPanel settings={defaults} onChange={() => {}} onClose={() => {}} />);
    expect(screen.getByRole("dialog", { name: /settings/i })).toBeInTheDocument();
    expect(screen.getByRole("tab", { name: /general/i })).toHaveAttribute("aria-selected", "true");
    expect(screen.getByRole("tab", { name: /appearance/i })).toBeInTheDocument();
    expect(screen.queryByRole("tab", { name: /llm/i })).not.toBeInTheDocument();
    expect(screen.queryByRole("tab", { name: /voice/i })).not.toBeInTheDocument();
    expect(screen.getByText(/auto-save interval/i)).toBeInTheDocument();
    expect(screen.getByText(/notes are auto-saved/i)).toHaveTextContent(
      "Notes are auto-saved 2 seconds after you stop typing",
    );
    expect(screen.getByText(/choose where notes/i)).toHaveTextContent(
      "Choose where notes and metadata are stored",
    );
    expect(screen.getByText("(Default app data folder)")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /choose folder/i })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /move existing notes here/i })).toBeInTheDocument();
    expect(screen.getByText(/press/i)).toHaveTextContent("Press ⌘, to open settings");

    await userEvent.click(screen.getByRole("tab", { name: /appearance/i }));
    expect(screen.getByRole("tab", { name: /appearance/i })).toHaveAttribute("aria-selected", "true");
    expect(screen.getByLabelText(/epub font size/i)).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /sepia/i })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /save changes/i })).toBeInTheDocument();
  });

  it("theme button forwards as string", () => {
    const onChange = vi.fn();
    render(<ReaderSettingsPanel settings={defaults} onChange={onChange} onClose={() => {}} />);
    fireEvent.click(screen.getByRole("tab", { name: /appearance/i }));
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
