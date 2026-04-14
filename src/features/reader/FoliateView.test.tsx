import { render, screen } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { FoliateView } from "./FoliateView";

const postMessage = vi.fn();

describe("FoliateView", () => {
  beforeEach(() => {
    postMessage.mockClear();
    Object.defineProperty(HTMLIFrameElement.prototype, "contentWindow", {
      configurable: true,
      value: { postMessage },
    });
  });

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

  it("posts annotations when highlights change", () => {
    const { rerender } = render(
      <FoliateView
        bytes={new Uint8Array([1, 2, 3])}
        format="epub"
        initialLocation={null}
        onLocationChanged={vi.fn()}
        highlights={[]}
      />,
    );

    rerender(
      <FoliateView
        bytes={new Uint8Array([1, 2, 3])}
        format="epub"
        initialLocation={null}
        onLocationChanged={vi.fn()}
        highlights={[
          {
            id: "h1",
            bookId: "b1",
            location: "epubcfi(/6/4)",
            text: "hello",
            color: "yellow",
            noteId: null,
            createdAt: 0,
            updatedAt: 0,
          },
        ]}
      />,
    );

    expect(postMessage).toHaveBeenCalledWith(
      expect.objectContaining({
        type: "setAnnotations",
        annotations: [
          { id: "h1", value: "epubcfi(/6/4)", color: "yellow" },
        ],
      }),
      "*",
    );
  });
});
