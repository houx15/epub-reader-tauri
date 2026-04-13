import { render, screen } from "@testing-library/react";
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
});
