import type { Settings } from "../../ipc/types";

export type Format = "epub" | "pdf" | "txt";

export interface Annotation {
  id: string;
  value: string;
  color: string;
}

interface LocationChangedEvent {
  location: string;
  progress: number;
}

interface ReaderErrorEvent {
  type: "readerError";
  message: string;
}

interface BookLoadedEvent {
  type: "bookLoaded";
}

interface SelectionChangedEvent {
  text: string;
  location: string;
  x?: number;
  y?: number;
}

type EventMap = {
  ready: void;
  bookLoaded: BookLoadedEvent;
  readerError: ReaderErrorEvent;
  locationChanged: LocationChangedEvent;
  selectionChanged: SelectionChangedEvent;
  selectionCleared: SelectionChangedEvent;
};

type Handler<K extends keyof EventMap> = (payload: EventMap[K]) => void;

export class FoliateBridge {
  private handlers: { [K in keyof EventMap]?: Set<Handler<K>> } = {};
  private listener: (e: MessageEvent) => void;

  constructor(private iframe: HTMLIFrameElement) {
    this.listener = (e: MessageEvent) => this.onMessage(e);
    window.addEventListener("message", this.listener);
  }

  loadBook(bytes: Uint8Array, format: Format): void {
    this.post({ type: "loadBook", bytes, format });
  }

  goToLocation(location: string): void {
    this.post({ type: "goToLocation", location });
  }

  nextPage(): void {
    this.post({ type: "nextPage" });
  }

  prevPage(): void {
    this.post({ type: "prevPage" });
  }

  applySettings(settings: Settings): void {
    this.post({ type: "applySettings", payload: settings });
  }

  setAnnotations(annotations: Annotation[]): void {
    this.post({ type: "setAnnotations", annotations });
  }

  on<K extends keyof EventMap>(type: K, handler: Handler<K>): void {
    let set = this.handlers[type] as Set<Handler<K>> | undefined;
    if (!set) {
      set = new Set<Handler<K>>();
      (this.handlers as Record<string, Set<Handler<K>>>)[type] = set;
    }
    set.add(handler);
  }

  off<K extends keyof EventMap>(type: K, handler: Handler<K>): void {
    this.handlers[type]?.delete(handler);
  }

  dispose(): void {
    window.removeEventListener("message", this.listener);
    this.handlers = {};
  }

  private post(msg: object): void {
    this.iframe.contentWindow?.postMessage(msg, "*");
  }

  private onMessage(e: MessageEvent): void {
    const data = e.data as { type?: keyof EventMap } & Record<string, unknown>;
    if (!data?.type) return;
    const set = this.handlers[data.type];
    if (!set) return;
    for (const h of set) {
      (h as (p: unknown) => void)(data);
    }
  }
}
