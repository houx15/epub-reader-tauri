# Tauri EPUB Reader — v1 Design

**Date:** 2026-04-13
**Status:** Approved (awaiting user review of written spec)
**Stage:** 1 of 2 — reader only, no AI

## 1. Goal

Build a Tauri desktop reading app that "enlights me, makes me love reading." Stage 1 is a clean, focused reader for EPUB, PDF, and TXT. Stage 2 (deferred) adds AI features on top of the same core.

A predecessor Electron app exists at `reference/my-epub-reader/` with many messy features. This v1 is a deliberate reset: take only what serves deep reading, leave the rest for stage 2.

## 2. Stage 1 Scope

**In scope**

- Read EPUB, PDF, and TXT in a single paginated view
- Beautiful typography with CJK support (fonts, size, line-height, margin, justification, CJK spacing)
- Book-like feel: paginated layout, page turns via click/keyboard, spine-like status bar
- Distraction-free chrome (auto-hiding top bar and status bar)
- Reading position memory per book (resume exactly where you left off)
- Highlights with 5 colors, attached notes, Tiptap WYSIWYG editor, markdown import/export
- Reading stats (time read per day, progress %)
- Minimal recent-books shelf (no full library)

**Out of scope (deferred to stage 2)**

- All AI features: chat, context retrieval, summarization, voice
- FTS5 full-text search
- Cross-book search
- Library management beyond recent list
- Cloud sync

## 3. Non-Goals

- PDF editing or annotation export beyond highlights
- MOBI / AZW3 / FB2 support
- Mobile or web targets

## 4. Success Criteria

1. Open any EPUB, PDF, or TXT from disk. First page renders in under 1 second for books under 5 MB.
2. Close and reopen the app: last-read book resumes at the exact prior location.
3. Select text → highlight → attach note → export all notes as markdown. Exported markdown contains the highlighted text verbatim.
4. Typography controls change font/size/spacing live with no visible reflow lag.
5. `cargo test` and `pnpm test` both green. Three Playwright smoke tests green.
6. tdd-guardian coverage gates pass: 80% line coverage on Rust, 70% on TS services/hooks.

## 5. Architecture

### 5.1 Stack

- **Shell:** Tauri 2 (Rust backend + system webview)
- **Frontend:** React 18 + TypeScript + Vite
- **Renderer:** `foliate-js` — single paginated view supporting EPUB/PDF/TXT, mounted in a same-origin iframe
- **Frontend state:** Zustand for ephemeral UI state; TanStack Query for IPC-backed data caching
- **Editor:** Tiptap (WYSIWYG notes with markdown import/export)
- **Durable state:** SQLite via `rusqlite`, owned entirely by Rust. One DB file in the app's data dir.
- **Testing:** `cargo test` (Rust + in-memory SQLite), Vitest (TS), Playwright via `tauri-driver` for 3 E2E smokes

### 5.2 Process boundary

```
┌─────────────── Webview (React) ───────────────┐
│  App shell · Reader · Library · Notebook     │
│  foliate-js iframe · Tiptap · Zustand UI     │
│              ▲                                │
│              │ invoke()                       │
└──────────────┼────────────────────────────────┘
               │  Tauri IPC (typed commands)
┌──────────────┼────────────────────────────────┐
│  Rust core                                    │
│  commands::{library, reading, highlights,    │
│              notes, settings, files, stats}  │
│  db (rusqlite + migrations) · fs (book bytes)│
└───────────────────────────────────────────────┘
```

**Key principle:** the webview never touches disk directly. Every read/write goes through a Rust command. This is the one clean seam for TDD and the growth point for stage 2 (FTS5, embeddings, LLM clients).

### 5.3 Directory layout

```
src/                    # React frontend
  app/                  # shell, routing
  features/
    library/            # recent books screen
    reader/             # foliate-js integration, selection, toolbar
    notebook/           # Tiptap + notes panel
    settings/           # typography, theme
    stats/              # reading stats widgets
  ipc/                  # typed wrappers around invoke()
  stores/               # Zustand (UI-only)
src-tauri/
  src/
    commands/           # one module per feature
    db/                 # schema, migrations, queries
    models/             # Rust structs mirroring TS types
    error.rs            # AppError enum
    main.rs
  migrations/           # SQL migration files
tests/
  fixtures/             # sample epub/pdf/txt shared by Rust + Vitest + Playwright
  e2e/                  # Playwright + tauri-driver
docs/superpowers/specs/
```

## 6. Data Model (SQLite)

Migrations live in `src-tauri/migrations/` and run at startup. Foreign keys enabled via `PRAGMA foreign_keys = ON`.

```sql
-- One row per book the user has opened
CREATE TABLE books (
  id              TEXT PRIMARY KEY,        -- uuid
  file_path       TEXT NOT NULL UNIQUE,    -- absolute path on disk
  file_hash       TEXT NOT NULL,           -- sha256 of file bytes (detect moves)
  format          TEXT NOT NULL,           -- 'epub' | 'pdf' | 'txt'
  title           TEXT NOT NULL,
  author          TEXT,
  cover_path      TEXT,                    -- extracted cover in app data dir, nullable
  added_at        INTEGER NOT NULL,        -- unix ms
  last_opened_at  INTEGER                  -- unix ms, null if never opened
);
CREATE INDEX idx_books_last_opened ON books(last_opened_at DESC);

-- Reading position per book (one row per book)
CREATE TABLE reading_positions (
  book_id         TEXT PRIMARY KEY REFERENCES books(id) ON DELETE CASCADE,
  location        TEXT NOT NULL,           -- CFI for epub, page+offset for pdf, char offset for txt
  progress        REAL NOT NULL,           -- 0.0–1.0
  updated_at      INTEGER NOT NULL
);

-- Reading stats, aggregated per book per day
CREATE TABLE reading_sessions (
  id              INTEGER PRIMARY KEY AUTOINCREMENT,
  book_id         TEXT NOT NULL REFERENCES books(id) ON DELETE CASCADE,
  day             TEXT NOT NULL,           -- 'YYYY-MM-DD' in local tz
  seconds_read    INTEGER NOT NULL,
  UNIQUE(book_id, day)
);

-- Rich notes (Tiptap JSON). Tied to a book, optionally freestanding.
-- Declared before highlights so the FK below resolves.
CREATE TABLE notes (
  id              TEXT PRIMARY KEY,        -- uuid
  book_id         TEXT NOT NULL REFERENCES books(id) ON DELETE CASCADE,
  content_json    TEXT NOT NULL,           -- Tiptap doc JSON
  content_md      TEXT NOT NULL,           -- synced markdown mirror for export
  created_at      INTEGER NOT NULL,
  updated_at      INTEGER NOT NULL
);
CREATE INDEX idx_notes_book ON notes(book_id, updated_at);

-- Highlights
CREATE TABLE highlights (
  id              TEXT PRIMARY KEY,        -- uuid
  book_id         TEXT NOT NULL REFERENCES books(id) ON DELETE CASCADE,
  location        TEXT NOT NULL,           -- CFI range / pdf rect / txt offsets
  text            TEXT NOT NULL,           -- the highlighted text snapshot
  color           TEXT NOT NULL,           -- 'yellow'|'green'|'blue'|'pink'|'underline'
  note_id         TEXT REFERENCES notes(id) ON DELETE SET NULL,
  created_at      INTEGER NOT NULL,
  updated_at      INTEGER NOT NULL
);
CREATE INDEX idx_highlights_book ON highlights(book_id, created_at);

-- Global + per-book settings. Per-book overrides global when book_id is set.
CREATE TABLE settings (
  book_id         TEXT,                    -- NULL = global
  key             TEXT NOT NULL,
  value           TEXT NOT NULL,           -- JSON-encoded value
  PRIMARY KEY (book_id, key)
);
```

**Design notes**

- `file_hash` lets us detect a moved/renamed file and re-link instead of creating a duplicate.
- `reading_sessions` is rolled up per day to bound row count.
- Highlights and notes are separate tables linked via `note_id`. A highlight may exist without a note; a note is always tied to a book and may or may not be tied to a highlight.
- `content_md` is kept in sync on every note write so markdown export is trivial and stage-2 search works without a JSON parser.
- `settings` uses a composite PK so per-book typography overrides global defaults with no branching in query code.

**Deferred to stage 2:** FTS5 virtual tables, embeddings, chat sessions, AI provider config.

## 7. Tauri Command Surface

All commands return `Result<T, AppError>`. TS has a thin typed wrapper per command in `src/ipc/`.

```rust
// library
list_recent_books(limit: u32) -> Vec<BookSummary>
import_book(path: String) -> Book              // parse metadata, extract cover, insert
open_book(id: String) -> OpenedBook             // metadata + bumps last_opened_at
delete_book(id: String) -> ()                   // removes row + cover; file on disk untouched
rescan_book(id: String) -> Book                 // re-hash, update metadata if file changed

// reading
get_position(book_id: String) -> Option<ReadingPosition>
save_position(book_id: String, location: String, progress: f32) -> ()
log_reading_time(book_id: String, seconds: u32) -> ()

// highlights
list_highlights(book_id: String) -> Vec<Highlight>
create_highlight(input: NewHighlight) -> Highlight
update_highlight(id: String, patch: HighlightPatch) -> Highlight
delete_highlight(id: String) -> ()

// notes
list_notes(book_id: String) -> Vec<Note>
get_note(id: String) -> Option<Note>
upsert_note(input: NoteInput) -> Note           // writes both content_json and content_md
delete_note(id: String) -> ()
export_notes_markdown(book_id: String) -> String
import_notes_markdown(book_id: String, md: String) -> Vec<Note>

// settings
get_settings(book_id: Option<String>) -> SettingsMap   // global merged with per-book overrides
set_setting(book_id: Option<String>, key: String, value: JsonValue) -> ()

// files
pick_book_file() -> Option<String>              // native dialog, filters for epub/pdf/txt
read_book_bytes(id: String) -> Vec<u8>          // streams book bytes to foliate-js

// stats
get_reading_stats(book_id: Option<String>, range_days: u32) -> ReadingStats
```

**Design notes**

- `open_book` returns metadata only; `read_book_bytes` is separate so bytes aren't JSON-encoded twice.
- `import_book` is idempotent by `file_hash` — opening the same file twice does not create duplicates.
- `log_reading_time` is called by the frontend every 30s while the reader has focus and the user has been active within the last 60s.
- No AI, FTS, chat, or voice commands in v1. Module boundaries are ready for stage 2 to add `commands/ai/` and `commands/search/` without touching v1 code.

## 8. Frontend Structure

### 8.1 Screens

1. **Home / Recent** — minimal shelf. Grid of recently opened books (cover, title, author, progress %). "Open a book" button → `pick_book_file` → `import_book` → navigate to Reader. Empty state invites first import.
2. **Reader** — the main surface. Full-bleed foliate-js view + collapsible top bar + status bar. Notebook and Settings are panels inside Reader, not separate screens.

### 8.2 Reader layout

```
┌─────────────────────────────────────────────┐
│  ← Home    Title · Author           ⚙  📓  │  ← top bar (auto-hides)
├─────────────────────────────────────────────┤
│                                             │
│          foliate-js paginated view          │
│                                             │
├─────────────────────────────────────────────┤
│  Ch 4 · The Library      37%   p.142/386   │  ← status bar (auto-hides)
└─────────────────────────────────────────────┘
```

- Top bar and status bar auto-hide after 2s of no mouse movement.
- Click edges, arrow keys, and space turn pages.
- Selection popover: 5 highlight colors, add note, copy. Creating a highlight + note opens the Notebook panel pre-focused on the new note.

### 8.3 Feature modules

```
features/
  library/
    RecentGrid.tsx
    BookCard.tsx
    useRecentBooks.ts
  reader/
    ReaderScreen.tsx
    FoliateView.tsx          // iframe wrapper + message bridge
    Toolbar.tsx
    StatusBar.tsx
    SelectionPopover.tsx
    useReadingPosition.ts    // debounced save_position (300ms)
    useReadingTimer.ts       // log_reading_time every 30s
    useKeyboardNav.ts
  notebook/
    NotebookPanel.tsx
    NoteList.tsx
    NoteEditor.tsx           // Tiptap instance
    useNotes.ts
    markdown.ts              // Tiptap <-> md helpers (thin; heavy lifting in Rust)
  settings/
    SettingsPanel.tsx
    TypographyControls.tsx   // font, size, line-height, margin, justification, CJK spacing
    ThemeControls.tsx        // light/sepia/dark
    useSettings.ts
  stats/
    StatsWidget.tsx
    useStats.ts
```

### 8.4 State boundaries

- `stores/ui.ts` (Zustand): current route, panel open/closed, selection state, theme preview — pure UI.
- Durable data flows through TanStack Query keyed by book id. Save → invalidate → refetch is the default pattern.
- No global store for books, notes, or highlights. Query cache is the source of truth on the frontend.

### 8.5 foliate-js integration

- Mounted in a same-origin iframe per foliate-js convention.
- Tiny message bridge: parent → iframe (`loadBook(bytes)`, `goToLocation(cfi)`, `setTypography(opts)`) and iframe → parent (`selectionChanged`, `locationChanged`, `ready`).
- Bridge is one file (`FoliateView.tsx` + `foliateBridge.ts`) and is the only place foliate-js APIs leak. Everything else talks to the bridge.

## 9. Key Flows

**First-time open a book**

```
Home → "Open a book" → pick_book_file → import_book(path)
  Rust: hash file, parse metadata (epub: opf; pdf: pdfium; txt: filename),
        extract cover if epub, insert books row
  → navigate to /reader/:id → open_book + read_book_bytes
  → FoliateView.loadBook(bytes) → get_position (none) → start at beginning
```

**Resume reading**

```
Home → click recent card → /reader/:id → open_book + read_book_bytes
  → get_position → FoliateView.goToLocation(cfi)
  → page turns debounce-save via save_position (300ms)
  → reading timer logs log_reading_time every 30s while active
```

**Highlight + note**

```
User selects text → iframe posts selectionChanged
  → SelectionPopover → pick color → create_highlight
  → "Add note" → upsert_note(tied to highlight) → NotebookPanel opens
  → Tiptap edits → debounced upsert_note (500ms) keeps json + md in sync
```

**Export / import notes**

```
Notebook panel → "Export .md" → export_notes_markdown → save dialog → write file
"Import .md" → pick file → import_notes_markdown → Query invalidates → list refreshes
```

## 10. Error Handling

**`AppError` enum** (Rust, single source of truth):

```rust
pub enum AppError {
    Io(String),        // file missing, permission denied
    Parse(String),     // malformed epub, corrupt pdf
    Db(String),        // sqlite failure
    NotFound(String),  // book/note/highlight id unknown
    Invalid(String),   // validation (e.g., bad color, empty location)
}
```

Serialized to JSON on the IPC boundary. TS wrapper throws a typed `AppError` subclass. TanStack Query surfaces via `error` state.

**UI policy**

- **Recoverable** (parse error on import, file moved): toast with actionable CTA ("Locate file", "Try another book"). Never crash.
- **Unrecoverable** (DB corruption): error boundary screen with "Open data folder" and "Reset library" escape hatches.
- **Silent retry**: `save_position` and `log_reading_time` retry once then drop. Losing 30s of stats is acceptable; blocking the reader is not.

## 11. Testing Strategy (TDD, Balanced)

**Rust (`cargo test`) — discipline lives here**

- Every command has red → green → refactor history, enforced by tdd-guardian.
- Unit tests run against in-memory SQLite (`rusqlite::Connection::open_in_memory`).
- Migrations tested: fresh install + forward migration from empty DB.
- Parsers (epub metadata, txt encoding detection, pdf metadata) tested against real fixtures in `tests/fixtures/` (shared with Vitest and Playwright).
- Target: 80% line coverage.

**TS (Vitest + React Testing Library)**

- IPC wrappers: mocked `invoke`, assert call shape and error mapping.
- Hooks (`useReadingPosition`, `useNotes`, `useSettings`, `useReadingTimer`): mock IPC, assert state transitions and debouncing.
- Components: NoteEditor (Tiptap ↔ md roundtrip), SelectionPopover (color selection), TypographyControls (slider → setting dispatch).
- `foliateBridge.ts`: messages in/out mocked against a fake iframe.
- Target: 70% coverage on services and hooks. Visual components excluded from gate.

**E2E (Playwright + `tauri-driver`) — 3 smokes**

1. Import fixture epub → first page renders → close app → reopen → resumes at same location.
2. Open fixture epub → select text → highlight yellow → note appears in notebook → exported markdown contains highlighted text.
3. Open fixture pdf and fixture txt → each renders → page turn works for both.

**Fixtures committed to repo under `tests/fixtures/`**

- `pride-and-prejudice.epub` (public domain)
- `sample.pdf`
- `sample.txt`

## 12. Stage 2 Seams (Deferred, but Designed For)

The v1 architecture intentionally leaves room for stage 2 AI features without rewriting:

- Rust `commands/` module split means adding `commands/ai/` and `commands/search/` is additive.
- `content_md` on notes already gives FTS5 a searchable text column.
- `reading_positions.location` is format-agnostic, so context retrieval can key on it later.
- No AI provider config, chat sessions, or voice state machine in v1 — they do not exist yet.

## 13. Open Questions

None at spec-writing time. All design choices above were approved during brainstorming on 2026-04-13.
