import { describe, it, expect, beforeEach } from "vitest";
import { useUiStore } from "./ui";

describe("ui store", () => {
  beforeEach(() => {
    useUiStore.setState({ chromeVisible: true });
  });

  it("toggles chrome visibility", () => {
    useUiStore.getState().setChromeVisible(false);
    expect(useUiStore.getState().chromeVisible).toBe(false);
  });
});
