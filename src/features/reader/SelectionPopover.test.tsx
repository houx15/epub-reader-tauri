import { describe, it, expect, vi } from "vitest";
import { fireEvent, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { SelectionPopover } from "./SelectionPopover";

describe("SelectionPopover", () => {
  it("renders reference-style reading actions when selection present", () => {
    render(
      <SelectionPopover
        selection={{ text: "hello", location: "loc" }}
        onHighlight={() => {}}
        onUnderline={() => {}}
        onAddNote={() => {}}
        onDismiss={() => {}}
      />,
    );
    expect(screen.getByRole("button", { name: /^highlight$/i })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /^underline$/i })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /^note$/i })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /^copy$/i })).toBeInTheDocument();
  });

  it("creates a yellow highlight when Highlight is clicked", async () => {
    const onHighlight = vi.fn();
    render(
      <SelectionPopover
        selection={{ text: "hello", location: "loc" }}
        onHighlight={onHighlight}
        onUnderline={() => {}}
        onAddNote={() => {}}
        onDismiss={() => {}}
      />,
    );
    await userEvent.click(screen.getByRole("button", { name: /^highlight$/i }));
    expect(onHighlight).toHaveBeenCalledWith("yellow");
  });

  it("creates an underline when Underline is clicked", async () => {
    const onUnderline = vi.fn();
    render(
      <SelectionPopover
        selection={{ text: "hello", location: "loc" }}
        onHighlight={() => {}}
        onUnderline={onUnderline}
        onAddNote={() => {}}
        onDismiss={() => {}}
      />,
    );
    await userEvent.click(screen.getByRole("button", { name: /^underline$/i }));
    expect(onUnderline).toHaveBeenCalled();
  });

  it("dismisses when clicking outside or pressing Escape", () => {
    const onDismiss = vi.fn();
    render(
      <div>
        <button type="button">outside</button>
        <SelectionPopover
          selection={{ text: "hello", location: "loc" }}
          onHighlight={() => {}}
          onUnderline={() => {}}
          onAddNote={() => {}}
          onDismiss={onDismiss}
        />
      </div>,
    );
    fireEvent.mouseDown(screen.getByRole("button", { name: /outside/i }));
    expect(onDismiss).toHaveBeenCalledTimes(1);
    fireEvent.keyDown(document, { key: "Escape" });
    expect(onDismiss).toHaveBeenCalledTimes(2);
  });

  it("renders nothing when selection is null", () => {
    const { container } = render(
      <SelectionPopover
        selection={null}
        onHighlight={() => {}}
        onUnderline={() => {}}
        onAddNote={() => {}}
        onDismiss={() => {}}
      />,
    );
    expect(container).toBeEmptyDOMElement();
  });
});
