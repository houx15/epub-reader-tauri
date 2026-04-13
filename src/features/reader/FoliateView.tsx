import { useEffect, useRef } from "react";
import { FoliateBridge, type Format } from "./foliateBridge";
import type { Settings } from "../../ipc/types";

export interface FoliateController {
  nextPage: () => void;
  prevPage: () => void;
}

interface Props {
  bytes: Uint8Array;
  format: Format;
  initialLocation: string | null;
  onLocationChanged: (loc: string, progress: number) => void;
  onReady?: () => void;
  onController?: (controller: FoliateController) => void;
  onSelectionChanged?: (sel: { text: string; location: string }) => void;
  settings?: Settings | null;
}

export function FoliateView({
  bytes,
  format,
  initialLocation,
  onLocationChanged,
  onReady,
  onController,
  onSelectionChanged,
  settings,
}: Props) {
  const ref = useRef<HTMLIFrameElement | null>(null);
  const bridgeRef = useRef<FoliateBridge | null>(null);
  const settingsRef = useRef<Settings | null>(settings ?? null);

  useEffect(() => {
    settingsRef.current = settings ?? null;
    if (settings) bridgeRef.current?.applySettings(settings);
  }, [settings]);

  useEffect(() => {
    const iframe = ref.current;
    if (!iframe) return;
    const bridge = new FoliateBridge(iframe);
    bridgeRef.current = bridge;
    onController?.({
      nextPage: () => bridge.nextPage(),
      prevPage: () => bridge.prevPage(),
    });

    const handleReady = () => {
      if (initialLocation) bridge.goToLocation(initialLocation);
      if (settingsRef.current) bridge.applySettings(settingsRef.current);
      onReady?.();
    };
    const handleLoc = ({ location, progress }: { location: string; progress: number }) =>
      onLocationChanged(location, progress);

    const handleSel = (sel: { text: string; location: string }) =>
      onSelectionChanged?.({ text: sel.text, location: sel.location });

    bridge.on("ready", handleReady);
    bridge.on("locationChanged", handleLoc);
    bridge.on("selectionChanged", handleSel);

    const onLoad = () => bridge.loadBook(bytes, format);
    iframe.addEventListener("load", onLoad);
    if (iframe.contentDocument?.readyState === "complete") onLoad();

    return () => {
      iframe.removeEventListener("load", onLoad);
      bridge.dispose();
    };
    // Intentionally run once per book — parent remounts when bytes change.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [bytes, format]);

  return (
    <iframe
      ref={ref}
      src="/foliate-host.html"
      title="reader"
      style={{ width: "100%", height: "100%", border: 0 }}
    />
  );
}
