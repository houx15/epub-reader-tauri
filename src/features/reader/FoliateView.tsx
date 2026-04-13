import { useEffect, useRef } from "react";
import { FoliateBridge, type Format } from "./foliateBridge";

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
}

export function FoliateView({
  bytes,
  format,
  initialLocation,
  onLocationChanged,
  onReady,
  onController,
}: Props) {
  const ref = useRef<HTMLIFrameElement | null>(null);
  const bridgeRef = useRef<FoliateBridge | null>(null);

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
      onReady?.();
    };
    const handleLoc = ({ location, progress }: { location: string; progress: number }) =>
      onLocationChanged(location, progress);

    bridge.on("ready", handleReady);
    bridge.on("locationChanged", handleLoc);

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
