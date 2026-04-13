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
      "*"
    );
    expect(post.mock.calls[0][0].bytes).toBeInstanceOf(Uint8Array);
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
});
