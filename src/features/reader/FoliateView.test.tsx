import { render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { FoliateView } from "./FoliateView";

describe("FoliateView", () => {
  it("renders the reader iframe with an accessible title", () => {
    render(
      <FoliateView
        bytes={new Uint8Array([1, 2, 3])}
        format="epub"
        initialLocation={null}
        onLocationChanged={vi.fn()}
        onBookLoaded={vi.fn()}
        onReaderError={vi.fn()}
      />,
    );

    expect(screen.getByTitle("reader")).toBeInTheDocument();
  });

  it("forwards bookLoaded and readerError bridge messages to callbacks", () => {
    const onBookLoaded = vi.fn();
    const onReaderError = vi.fn();

    render(
      <FoliateView
        bytes={new Uint8Array([1, 2, 3])}
        format="epub"
        initialLocation={null}
        onLocationChanged={vi.fn()}
        onBookLoaded={onBookLoaded}
        onReaderError={onReaderError}
      />,
    );

    window.dispatchEvent(
      new MessageEvent("message", {
        data: { type: "bookLoaded" },
      }),
    );
    window.dispatchEvent(
      new MessageEvent("message", {
        data: {
          type: "readerError",
          message: "UnsupportedTypeError: File type not supported",
        },
      }),
    );

    expect(onBookLoaded).toHaveBeenCalledWith();
    expect(onReaderError).toHaveBeenCalledWith(
      "UnsupportedTypeError: File type not supported",
    );
  });
});
