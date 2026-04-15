import { useEffect, useRef } from "react";
import { FoliateBridge, type Format } from "./foliateBridge";
import type { Highlight, Settings } from "../../ipc/types";

export interface FoliateController {
  nextPage: () => void;
  prevPage: () => void;
}

interface Props {
  bytes: Uint8Array;
  format: Format;
  initialLocation: string | null;
  onLocationChanged: (loc: string, progress: number) => void;
  onBookLoaded?: () => void;
  onReaderError?: (message: string) => void;
  onReady?: () => void;
  onController?: (controller: FoliateController) => void;
  onSelectionChanged?: (sel: { text: string; location: string; x?: number; y?: number }) => void;
  settings?: Settings | null;
  highlights?: Highlight[];
}

export function FoliateView({
  bytes,
  format,
  initialLocation,
  onLocationChanged,
  onBookLoaded,
  onReaderError,
  onReady,
  onController,
  onSelectionChanged,
  settings,
  highlights = [],
}: Props) {
  const ref = useRef<HTMLIFrameElement | null>(null);
  const bridgeRef = useRef<FoliateBridge | null>(null);
  const settingsRef = useRef<Settings | null>(settings ?? null);
  const onBookLoadedRef = useRef<Props["onBookLoaded"]>(onBookLoaded);
  const onReaderErrorRef = useRef<Props["onReaderError"]>(onReaderError);

  useEffect(() => {
    settingsRef.current = settings ?? null;
    if (settings) bridgeRef.current?.applySettings(settings);
  }, [settings]);

  useEffect(() => {
    bridgeRef.current?.setAnnotations(
      highlights.map((highlight) => ({
        id: highlight.id,
        value: highlight.location,
        color: highlight.color,
      })),
    );
  }, [highlights]);

  useEffect(() => {
    onBookLoadedRef.current = onBookLoaded;
  }, [onBookLoaded]);

  useEffect(() => {
    onReaderErrorRef.current = onReaderError;
  }, [onReaderError]);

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
      bridge.setAnnotations(
        highlights.map((highlight) => ({
          id: highlight.id,
          value: highlight.location,
          color: highlight.color,
        })),
      );
      onReady?.();
    };
    const handleLoc = ({ location, progress }: { location: string; progress: number }) =>
      onLocationChanged(location, progress);
    const handleBookLoaded = () => onBookLoadedRef.current?.();
    const handleReaderError = ({ message }: { message: string }) =>
      onReaderErrorRef.current?.(message);

    const handleSel = (sel: { text: string; location: string; x?: number; y?: number }) => {
      const rect = iframe.getBoundingClientRect();
      onSelectionChanged?.({
        text: sel.text,
        location: sel.location,
        x: typeof sel.x === "number" ? rect.left + sel.x : undefined,
        y: typeof sel.y === "number" ? rect.top + sel.y : undefined,
      });
    };

    bridge.on("ready", handleReady);
    bridge.on("bookLoaded", handleBookLoaded);
    bridge.on("readerError", handleReaderError);
    bridge.on("locationChanged", handleLoc);
    bridge.on("selectionChanged", handleSel);
    bridge.on("selectionCleared", handleSel);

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
    />
  );
}
