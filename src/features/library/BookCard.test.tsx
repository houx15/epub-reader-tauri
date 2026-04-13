import { describe, it, expect, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { BookCard } from "./BookCard";

const summary = {
  id: "b1",
  title: "Pride and Prejudice",
  author: "Jane Austen",
  coverPath: null,
  format: "epub" as const,
  progress: 0.37,
  lastOpenedAt: 1,
};

describe("BookCard", () => {
  it("renders title, author, and progress percent", () => {
    render(<BookCard summary={summary} onOpen={() => {}} />);
    expect(screen.getByText("Pride and Prejudice")).toBeInTheDocument();
    expect(screen.getByText(/Jane Austen/)).toBeInTheDocument();
    expect(screen.getByText(/37%/)).toBeInTheDocument();
  });

  it("calls onOpen with id when clicked", async () => {
    const onOpen = vi.fn();
    render(<BookCard summary={summary} onOpen={onOpen} />);
    await userEvent.click(screen.getByRole("button"));
    expect(onOpen).toHaveBeenCalledWith("b1");
  });
});
