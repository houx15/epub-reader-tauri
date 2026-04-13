import { describe, it, expect, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { SelectionPopover } from "./SelectionPopover";

describe("SelectionPopover", () => {
  it("renders 5 color buttons + Add note button when selection present", () => {
    render(
      <SelectionPopover
        selection={{ text: "hello", location: "loc" }}
        onHighlight={() => {}}
        onAddNote={() => {}}
        onDismiss={() => {}}
      />,
    );
    expect(screen.getByRole("button", { name: /yellow/i })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /green/i })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /blue/i })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /pink/i })).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: /underline/i }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: /add note/i }),
    ).toBeInTheDocument();
  });

  it("calls onHighlight with color when color clicked", async () => {
    const onHighlight = vi.fn();
    render(
      <SelectionPopover
        selection={{ text: "hello", location: "loc" }}
        onHighlight={onHighlight}
        onAddNote={() => {}}
        onDismiss={() => {}}
      />,
    );
    await userEvent.click(screen.getByRole("button", { name: /yellow/i }));
    expect(onHighlight).toHaveBeenCalledWith("yellow");
  });

  it("renders nothing when selection is null", () => {
    const { container } = render(
      <SelectionPopover
        selection={null}
        onHighlight={() => {}}
        onAddNote={() => {}}
        onDismiss={() => {}}
      />,
    );
    expect(container).toBeEmptyDOMElement();
  });
});
