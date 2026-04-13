# epub-reader-tauri

A minimalist, distraction-free desktop reader for EPUB, PDF, and TXT — built with Tauri 2, Rust, and React 19. Stage 1 focuses on beautiful typography, book-like feel, position memory, highlights, notes, and reading stats. Stage 2 (AI-supported reading) is deferred.

## Status

Stage 1 is feature-complete across three TDD-driven plans:

| Plan | Scope | Commits |
|---|---|---|
| **Plan 1** | Foundation: Rust crate, SQLite schema, EPUB/PDF/TXT parsers, library/reading/files commands, foliate-js bridge, Home + Reader screens, Playwright smoke | Phases A–L |
| **Plan 2** | Highlights with color picker, notes with Tiptap + markdown, notebook panel with export/import | Phases M–S |
| **Plan 3** | Per-book typography + theme settings, reading stats widget, typed `noteId` on highlights, coverage hygiene | Phases T–Z |

**Tests:** 58 Rust + 67 TypeScript + 1 Playwright = **126 passing**.
**Coverage:** 85.36% stmts / 77.5% branches / 81.08% funcs / 85.91% lines (thresholds 70/60/70/70).

See [`docs/superpowers/plan-3-summary.md`](docs/superpowers/plan-3-summary.md) for the Plan 3 summary and [`docs/superpowers/specs/`](docs/superpowers/specs/) for the full design.

## Features

- **Formats:** EPUB (OPF parsing via `quick-xml`), PDF (`lopdf` metadata), TXT (`encoding_rs` with UTF-8/GBK fallback)
- **Reader:** foliate-js vendored in `public/foliate-js/`, driven through a postMessage bridge; keyboard page-turn; live progress
- **Typography controls:** font family (serif/sans/system), font size 12–32, line height 1.2–2.2, margin 16–120, justify, CJK spacing
- **Themes:** light / sepia / dark, applied via CSS vars + `view.renderer.setStyles` inside the iframe
- **Position memory:** per-book CFI persisted on every location change
- **Highlights:** 5 colors (yellow/green/blue/pink/underline), optional link to a note
- **Notes:** Tiptap-based editor with markdown export/import through the system clipboard
- **Stats:** reading sessions aggregated into total minutes, days read, and a 7-day sparkline on Home
- **Per-book settings:** every setting can be overridden per book; global falls back as the default

## Tech stack

- **Shell:** Tauri 2, `tauri-plugin-dialog`, `tauri-plugin-opener`
- **Backend:** Rust — `rusqlite` (bundled), `serde`, `uuid`, `sha2`, `zip`, `quick-xml`, `lopdf`, `encoding_rs`, `thiserror`, `tokio`
- **Frontend:** React 19 + TypeScript + Vite, TanStack Query v5, React Router, `@tiptap/react` + `tiptap-markdown`
- **Testing:** Rust built-in `#[test]`, Vitest + @testing-library/react + jsdom 26, Playwright against the Vite dev server
- **Quality gates:** tdd-guardian (70/60/70/70 coverage thresholds)

## Project layout

```
src-tauri/           Rust backend
  src/commands/      library, reading, files, highlights, notes, settings, stats
  src/db/            Db, models, settings repo, migrations runner
  src/parsers/       epub, pdf, txt
  migrations/0001_initial.sql
src/
  ipc/               typed Tauri command wrappers
  features/library/  HomeScreen, RecentGrid, StatsWidget
  features/reader/   ReaderScreen, FoliateView, Toolbar, SelectionPopover,
                     TypographyControls, ThemeControls, ReaderSettingsPanel
  features/notebook/ NotebookPanel, NoteEditor, useHighlights, useNotes
public/
  foliate-js/        vendored reader engine
  foliate-host.html  iframe host + message bridge
tests/
  fixtures/          sample EPUB/PDF/TXT
  e2e/               Playwright smoke
docs/
  superpowers/specs/ design docs
  superpowers/plans/ TDD plans (1, 2, 3)
```

## Development

```bash
pnpm install
pnpm tauri dev            # desktop app
pnpm dev                  # web frontend only (useful for tests)

pnpm test                 # vitest
pnpm test:coverage        # vitest + coverage report
cargo test --manifest-path src-tauri/Cargo.toml
pnpm exec playwright test
```

## Data model (summary)

All tables live in `src-tauri/migrations/0001_initial.sql`:

- `books` — id, title, author, format, file_path, file_hash, added_at
- `reading_positions` — book_id, location, progress, updated_at
- `reading_sessions` — book_id, day, seconds_read (UNIQUE per day)
- `notes` — id, book_id, content_json, content_md, timestamps
- `highlights` — id, book_id, location, text, color, optional `note_id`
- `settings` — (book_id, key) → value; `book_id IS NULL` = global default

## IPC surface

Library: `import_book`, `list_recent`, `open_book`, `delete_book`, `rescan_library`
Reading: `get_position`, `save_position`, `log_reading_time`
Files: `read_book_bytes`
Highlights: `create_highlight`, `list_highlights`, `update_highlight`, `delete_highlight`
Notes: `upsert_note`, `list_notes`, `get_note`, `delete_note`, `export_notes_markdown`, `import_notes_markdown`
Settings: `cmd_get_settings`, `cmd_set_setting`
Stats: `cmd_get_reading_stats`

## Roadmap

- Visual rendering of highlight annotations inside foliate-js
- Distraction-free auto-hide timers for toolbar/status bar
- Stage 2: AI-supported reading (summaries, Q&A, vocabulary)

## License

Private project — not yet published.
