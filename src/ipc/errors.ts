export type AppErrorKind = "Io" | "Parse" | "Db" | "NotFound" | "Invalid";

const KNOWN_KINDS: readonly AppErrorKind[] = [
  "Io",
  "Parse",
  "Db",
  "NotFound",
  "Invalid",
];

export class AppError extends Error {
  constructor(public kind: AppErrorKind, message: string) {
    super(message);
    this.name = `AppError(${kind})`;
  }
}

export function parseAppError(raw: unknown): AppError {
  if (
    raw &&
    typeof raw === "object" &&
    "kind" in raw &&
    "message" in raw &&
    typeof (raw as { kind: unknown }).kind === "string" &&
    typeof (raw as { message: unknown }).message === "string"
  ) {
    const r = raw as { kind: string; message: string };
    if ((KNOWN_KINDS as readonly string[]).includes(r.kind)) {
      return new AppError(r.kind as AppErrorKind, r.message);
    }
  }
  const message = typeof raw === "string" ? raw : JSON.stringify(raw);
  return new AppError("Io", message);
}
