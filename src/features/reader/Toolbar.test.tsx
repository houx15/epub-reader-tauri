import { fireEvent, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { Toolbar } from "./Toolbar";

describe("Toolbar", () => {
  it("renders title and author, back button invokes onBack", async () => {
    const onBack = vi.fn();
    render(<Toolbar title="My Book" author="Jane Doe" onBack={onBack} />);

    expect(screen.getByText("My Book")).toBeInTheDocument();
    expect(screen.getByText("Jane Doe")).toBeInTheDocument();

    await userEvent.click(screen.getByRole("button", { name: /back/i }));
    expect(onBack).toHaveBeenCalledTimes(1);
  });

  it("renders settings button when onToggleSettings provided", () => {
    const onToggle = vi.fn();
    render(
      <Toolbar
        title="T"
        author="A"
        onBack={() => {}}
        onToggleSettings={onToggle}
      />,
    );
    fireEvent.click(screen.getByRole("button", { name: /settings/i }));
    expect(onToggle).toHaveBeenCalled();
  });
});
