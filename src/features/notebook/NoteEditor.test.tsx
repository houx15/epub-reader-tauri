import { describe, it, expect, vi } from "vitest";
import { render, screen, waitFor } from "@testing-library/react";
import type { Editor } from "@tiptap/react";
import { NoteEditor } from "./NoteEditor";

describe("NoteEditor", () => {
  it("renders initial markdown content", async () => {
    render(<NoteEditor initialMarkdown="hello world" onChange={() => {}} />);
    await waitFor(() => {
      expect(screen.getByText(/hello world/)).toBeInTheDocument();
    });
  });

  it("calls onChange with json+md when content changes", async () => {
    const onChange = vi.fn();
    let editor: Editor | null = null;
    render(
      <NoteEditor
        initialMarkdown=""
        onChange={onChange}
        onEditorReady={(e) => {
          editor = e;
        }}
      />,
    );
    await waitFor(() => expect(editor).not.toBeNull());
    editor!.commands.insertContent("hi");
    await waitFor(() => expect(onChange).toHaveBeenCalled());
    const lastCall = onChange.mock.calls[onChange.mock.calls.length - 1][0];
    expect(lastCall).toHaveProperty("json");
    expect(lastCall).toHaveProperty("markdown");
    expect(lastCall.markdown).toContain("hi");
  });
});
