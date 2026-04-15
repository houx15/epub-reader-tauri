import { describe, it, expect, vi } from "vitest";
import { FoliateBridge } from "./foliateBridge";

describe("FoliateBridge", () => {
  it("posts loadBook with book bytes", () => {
    const post = vi.fn();
    const iframe = { contentWindow: { postMessage: post } } as unknown as HTMLIFrameElement;
    const bridge = new FoliateBridge(iframe);
    const bytes = new Uint8Array([1, 2, 3]);
    bridge.loadBook(bytes, "epub");
    expect(post).toHaveBeenCalledWith(
      expect.objectContaining({ type: "loadBook", format: "epub" }),
      "*",
    );
    expect(post.mock.calls[0][0].bytes).toBeInstanceOf(Uint8Array);
    bridge.dispose();
  });

  it("applySettings posts applySettings message", () => {
    const iframe = document.createElement("iframe");
    const post = vi.fn();
    Object.defineProperty(iframe, "contentWindow", { value: { postMessage: post }, writable: true });
    const bridge = new FoliateBridge(iframe);
    bridge.applySettings({
      fontFamily: "serif",
      fontSize: 18,
      notesFontSize: 14,
      lineHeight: 1.6,
      margin: 48,
      justify: true,
      cjkSpacing: true,
      theme: "dark",
    });
    expect(post).toHaveBeenCalledWith(
      expect.objectContaining({ type: "applySettings", payload: expect.objectContaining({ theme: "dark" }) }),
      "*"
    );
    bridge.dispose();
  });

  it("setAnnotations posts annotations to the host", () => {
    const iframe = document.createElement("iframe");
    const post = vi.fn();
    Object.defineProperty(iframe, "contentWindow", { value: { postMessage: post }, writable: true });
    const bridge = new FoliateBridge(iframe);

    bridge.setAnnotations([
      { id: "h1", value: "epubcfi(/6/4)", color: "yellow" },
      { id: "h2", value: "epubcfi(/6/8)", color: "underline" },
    ]);

    expect(post).toHaveBeenCalledWith(
      expect.objectContaining({
        type: "setAnnotations",
        annotations: [
          { id: "h1", value: "epubcfi(/6/4)", color: "yellow" },
          { id: "h2", value: "epubcfi(/6/8)", color: "underline" },
        ],
      }),
      "*",
    );
    bridge.dispose();
  });

  it("calls handler when iframe posts locationChanged", () => {
    const iframe = { contentWindow: { postMessage: vi.fn() } } as unknown as HTMLIFrameElement;
    const bridge = new FoliateBridge(iframe);
    const onLocation = vi.fn();
    bridge.on("locationChanged", onLocation);
    window.dispatchEvent(
      new MessageEvent("message", {
        data: { type: "locationChanged", location: "epubcfi(/6/4)", progress: 0.1 },
      })
    );
    expect(onLocation).toHaveBeenCalledWith(
      expect.objectContaining({ location: "epubcfi(/6/4)", progress: 0.1 })
    );
    bridge.dispose();
  });

  it("calls handler when iframe posts bookLoaded", () => {
    const iframe = { contentWindow: { postMessage: vi.fn() } } as unknown as HTMLIFrameElement;
    const bridge = new FoliateBridge(iframe);
    const onBookLoaded = vi.fn();

    bridge.on("bookLoaded", onBookLoaded);
    window.dispatchEvent(
      new MessageEvent("message", {
        data: { type: "bookLoaded" },
      }),
    );

    expect(onBookLoaded).toHaveBeenCalledWith(expect.objectContaining({ type: "bookLoaded" }));
    bridge.dispose();
  });

  it("calls handler when iframe posts readerError", () => {
    const iframe = { contentWindow: { postMessage: vi.fn() } } as unknown as HTMLIFrameElement;
    const bridge = new FoliateBridge(iframe);
    const onReaderError = vi.fn();

    bridge.on("readerError", onReaderError);
    window.dispatchEvent(
      new MessageEvent("message", {
        data: { type: "readerError", message: "UnsupportedTypeError: File type not supported" },
      }),
    );

    expect(onReaderError).toHaveBeenCalledWith(
      expect.objectContaining({
        type: "readerError",
        message: "UnsupportedTypeError: File type not supported",
      }),
    );
    bridge.dispose();
  });
});
