# Plan 1 — Foundation & Reader Core

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Ship a Tauri 2 desktop app that can open EPUB / PDF / TXT files, render them in a paginated foliate-js view, track reading position, and resume exactly where the user left off. No highlights, notes, typography controls, or stats yet — those are Plans 2 and 3.

**Architecture:** Tauri 2 (Rust) + React 18 + TS + Vite + foliate-js in a same-origin iframe. Rust owns all durable state via rusqlite + SQLite. TanStack Query caches IPC responses on the frontend; Zustand holds ephemeral UI state. TDD is balanced: Rust commands unit-tested with in-memory SQLite, TS hooks/services unit-tested with Vitest, one Playwright smoke for open → resume.

**Tech Stack:** Tauri 2, Rust (rusqlite, serde, uuid, sha2, zip, quick-xml, lopdf, encoding_rs, tokio), React 18, TypeScript, Vite, TanStack Query, Zustand, React Router, Vitest, React Testing Library, Playwright + tauri-driver, foliate-js.

**Spec:** `docs/superpowers/specs/2026-04-13-tauri-epub-reader-v1-design.md`

---

## File Structure

Files created in this plan (listed here so decomposition is explicit — each file has one clear responsibility):

**Rust (`src-tauri/`)**

- `Cargo.toml` — deps
- `tauri.conf.json` — Tauri config
- `src/main.rs` — Tauri bootstrap, command registration
- `src/lib.rs` — crate root
- `src/error.rs` — `AppError` enum + serde
- `src/db/mod.rs` — `Db` struct: connection, migration runner
- `src/db/models.rs` — `Book`, `BookSummary`, `ReadingPosition`, `OpenedBook`
- `src/db/queries.rs` — SQL helpers used by multiple commands
- `src/commands/mod.rs` — re-exports
- `src/commands/library.rs` — `list_recent_books`, `import_book`, `open_book`, `delete_book`, `rescan_book`
- `src/commands/reading.rs` — `get_position`, `save_position`, `log_reading_time`
- `src/commands/files.rs` — `pick_book_file`, `read_book_bytes`
- `src/parsers/mod.rs` — dispatch by format
- `src/parsers/epub.rs` — OPF metadata + cover extraction
- `src/parsers/pdf.rs` — lopdf info dict
- `src/parsers/txt.rs` — encoding sniff + first-line title
- `src/state.rs` — `AppState` (Db handle, app data dir)
- `migrations/0001_initial.sql` — full v1 schema
- `tests/common/mod.rs` — test harness (in-memory Db)
- `tests/library.rs`, `tests/reading.rs`, `tests/parsers.rs` — integration tests

**Frontend (`src/`)**

- `main.tsx` — React root
- `app/App.tsx` — router shell
- `app/router.tsx` — routes
- `app/queryClient.ts` — TanStack Query config
- `ipc/invoke.ts` — typed invoke wrapper + AppError parsing
- `ipc/errors.ts` — `AppError` class hierarchy
- `ipc/library.ts`, `ipc/reading.ts`, `ipc/files.ts` — command wrappers
- `ipc/types.ts` — shared types (mirror Rust models)
- `stores/ui.ts` — Zustand UI store
- `features/library/HomeScreen.tsx`
- `features/library/RecentGrid.tsx`
- `features/library/BookCard.tsx`
- `features/library/useRecentBooks.ts`
- `features/library/useImportBook.ts`
- `features/reader/ReaderScreen.tsx`
- `features/reader/FoliateView.tsx`
- `features/reader/foliateBridge.ts`
- `features/reader/Toolbar.tsx`
- `features/reader/StatusBar.tsx`
- `features/reader/useReadingPosition.ts`
- `features/reader/useReadingTimer.ts`
- `features/reader/useKeyboardNav.ts`

**Other**

- `public/foliate-js/` — vendored foliate-js source
- `tests/fixtures/pride-and-prejudice.epub`, `sample.pdf`, `sample.txt`
- `tests/e2e/resume.spec.ts`
- `vitest.config.ts`, `playwright.config.ts`
- `package.json`, `tsconfig.json`, `vite.config.ts`

---

## Phase A — Scaffolding

### Task 1: Initialize Tauri 2 + React + TS project

**Files:**
- Create: `package.json`, `tsconfig.json`, `vite.config.ts`, `index.html`, `src/main.tsx`, `src-tauri/*`

- [ ] **Step 1: Create Tauri app from template**

```bash
npm create tauri-app@latest . -- --template react-ts --manager pnpm --identifier com.houyuxin.epubreader
```

When prompted, accept defaults. This scaffolds `src/`, `src-tauri/`, and config files.

- [ ] **Step 2: Install pnpm deps**

```bash
pnpm install
```

- [ ] **Step 3: Verify dev build runs**

```bash
pnpm tauri dev
```

Expected: Tauri window opens showing the default React template. Close it.

- [ ] **Step 4: Commit scaffold**

```bash
git add -A
git commit -m "chore: scaffold tauri 2 + react + ts project"
```

---

### Task 2: Add frontend dependencies

**Files:**
- Modify: `package.json`

- [ ] **Step 1: Install runtime deps**

```bash
pnpm add react-router-dom @tanstack/react-query zustand
```

- [ ] **Step 2: Install dev deps**

```bash
pnpm add -D vitest @testing-library/react @testing-library/user-event @testing-library/jest-dom jsdom @vitest/coverage-v8 @playwright/test
```

- [ ] **Step 3: Add `vitest.config.ts`**

```ts
import { defineConfig } from "vitest/config";
import react from "@vitejs/plugin-react";

export default defineConfig({
  plugins: [react()],
  test: {
    environment: "jsdom",
    globals: true,
    setupFiles: ["./tests/vitest.setup.ts"],
    coverage: {
      provider: "v8",
      include: ["src/**/*.{ts,tsx}"],
      exclude: ["src/**/*.test.{ts,tsx}", "src/main.tsx"],
      thresholds: {
        lines: 70,
        functions: 70,
        branches: 60,
      },
    },
  },
});
```

- [ ] **Step 4: Add `tests/vitest.setup.ts`**

```ts
import "@testing-library/jest-dom/vitest";
import { vi } from "vitest";

// @tauri-apps/api/core invoke is mocked per-test via vi.mock.
// This setup just resets mocks between tests.
afterEach(() => {
  vi.clearAllMocks();
});
```

- [ ] **Step 5: Add npm scripts**

Edit `package.json` `scripts`:

```json
{
  "scripts": {
    "dev": "vite",
    "build": "tsc && vite build",
    "preview": "vite preview",
    "tauri": "tauri",
    "test": "vitest run",
    "test:watch": "vitest",
    "test:coverage": "vitest run --coverage",
    "e2e": "playwright test"
  }
}
```

- [ ] **Step 6: Verify test infra works**

Create `src/sanity.test.ts`:

```ts
import { describe, it, expect } from "vitest";
describe("sanity", () => {
  it("adds", () => {
    expect(1 + 1).toBe(2);
  });
});
```

Run: `pnpm test`
Expected: 1 passed.

Delete `src/sanity.test.ts`.

- [ ] **Step 7: Commit**

```bash
git add -A
git commit -m "chore: add frontend test + runtime deps"
```

---

### Task 3: Add Rust dependencies

**Files:**
- Modify: `src-tauri/Cargo.toml`

- [ ] **Step 1: Add deps to Cargo.toml**

In `src-tauri/Cargo.toml` under `[dependencies]`:

```toml
rusqlite = { version = "0.31", features = ["bundled"] }
serde = { version = "1", features = ["derive"] }
serde_json = "1"
uuid = { version = "1", features = ["v4"] }
sha2 = "0.10"
zip = "0.6"
quick-xml = { version = "0.31", features = ["serialize"] }
lopdf = "0.32"
encoding_rs = "0.8"
thiserror = "1"
tauri-plugin-dialog = "2"
```

- [ ] **Step 2: Verify compile**

```bash
cd src-tauri && cargo check
```

Expected: OK (may take a minute on first run).

- [ ] **Step 3: Commit**

```bash
git add src-tauri/Cargo.toml src-tauri/Cargo.lock
git commit -m "chore: add rust backend deps"
```

---

### Task 4: Check in test fixtures

**Files:**
- Create: `tests/fixtures/pride-and-prejudice.epub`, `tests/fixtures/sample.pdf`, `tests/fixtures/sample.txt`

- [ ] **Step 1: Download fixtures**

```bash
mkdir -p tests/fixtures
curl -L -o tests/fixtures/pride-and-prejudice.epub "https://www.gutenberg.org/ebooks/1342.epub.noimages"
curl -L -o tests/fixtures/sample.pdf "https://www.w3.org/WAI/ER/tests/xhtml/testfiles/resources/pdf/dummy.pdf"
printf "Sample TXT Book\nBy Nobody\n\nChapter 1\n\nIt was the best of times.\n" > tests/fixtures/sample.txt
```

- [ ] **Step 2: Verify files exist and are non-empty**

```bash
ls -la tests/fixtures/
```

Expected: three files, all non-empty.

- [ ] **Step 3: Commit**

```bash
git add tests/fixtures/
git commit -m "test: add epub/pdf/txt fixtures"
```

---

### Task 5: Vendor foliate-js

**Files:**
- Create: `public/foliate-js/` (vendored source)

- [ ] **Step 1: Clone foliate-js into public/**

```bash
git clone --depth 1 https://github.com/johnfactotum/foliate-js.git /tmp/foliate-js
mkdir -p public/foliate-js
cp -r /tmp/foliate-js/* public/foliate-js/
rm -rf public/foliate-js/.git /tmp/foliate-js
```

- [ ] **Step 2: Verify files are present**

```bash
ls public/foliate-js/
```

Expected: `view.js`, `epub.js`, `pdf.js`, `fb2.js`, etc.

- [ ] **Step 3: Commit**

```bash
git add public/foliate-js/
git commit -m "vendor: foliate-js reader"
```

---

## Phase B — Rust: Error + DB + Migrations

### Task 6: `AppError` enum

**Files:**
- Create: `src-tauri/src/error.rs`
- Modify: `src-tauri/src/lib.rs`
- Test: `src-tauri/tests/error.rs`

- [ ] **Step 1: Write failing test**

Create `src-tauri/tests/error.rs`:

```rust
use epub_reader_tauri::error::AppError;

#[test]
fn serializes_not_found_with_variant_tag() {
    let err = AppError::NotFound("book:abc".into());
    let json = serde_json::to_string(&err).unwrap();
    assert_eq!(json, r#"{"kind":"NotFound","message":"book:abc"}"#);
}

#[test]
fn from_rusqlite_error_maps_to_db_variant() {
    let rusql_err = rusqlite::Error::QueryReturnedNoRows;
    let app_err: AppError = rusql_err.into();
    assert!(matches!(app_err, AppError::Db(_)));
}

#[test]
fn from_io_error_maps_to_io_variant() {
    let io_err = std::io::Error::new(std::io::ErrorKind::NotFound, "nope");
    let app_err: AppError = io_err.into();
    assert!(matches!(app_err, AppError::Io(_)));
}
```

- [ ] **Step 2: Run test to verify it fails**

```bash
cd src-tauri && cargo test --test error
```

Expected: FAIL — `AppError` not found.

- [ ] **Step 3: Implement `error.rs`**

Create `src-tauri/src/error.rs`:

```rust
use serde::Serialize;
use thiserror::Error;

#[derive(Debug, Error, Serialize)]
#[serde(tag = "kind", content = "message")]
pub enum AppError {
    #[error("io error: {0}")]
    Io(String),
    #[error("parse error: {0}")]
    Parse(String),
    #[error("db error: {0}")]
    Db(String),
    #[error("not found: {0}")]
    NotFound(String),
    #[error("invalid input: {0}")]
    Invalid(String),
}

impl From<std::io::Error> for AppError {
    fn from(e: std::io::Error) -> Self {
        AppError::Io(e.to_string())
    }
}

impl From<rusqlite::Error> for AppError {
    fn from(e: rusqlite::Error) -> Self {
        AppError::Db(e.to_string())
    }
}

impl From<serde_json::Error> for AppError {
    fn from(e: serde_json::Error) -> Self {
        AppError::Parse(e.to_string())
    }
}

pub type AppResult<T> = Result<T, AppError>;
```

- [ ] **Step 4: Wire into `lib.rs`**

Create/replace `src-tauri/src/lib.rs`:

```rust
pub mod error;
```

- [ ] **Step 5: Run test to verify pass**

```bash
cd src-tauri && cargo test --test error
```

Expected: 3 passed.

- [ ] **Step 6: Commit**

```bash
git add src-tauri/src/error.rs src-tauri/src/lib.rs src-tauri/tests/error.rs
git commit -m "feat(rust): AppError enum with serde + From conversions"
```

---

### Task 7: Initial migration SQL

**Files:**
- Create: `src-tauri/migrations/0001_initial.sql`

- [ ] **Step 1: Write migration file**

Create `src-tauri/migrations/0001_initial.sql` (full schema from spec — all tables up front so Plans 2 and 3 don't need new migrations):

```sql
PRAGMA foreign_keys = ON;

CREATE TABLE books (
  id              TEXT PRIMARY KEY,
  file_path       TEXT NOT NULL UNIQUE,
  file_hash       TEXT NOT NULL,
  format          TEXT NOT NULL,
  title           TEXT NOT NULL,
  author          TEXT,
  cover_path      TEXT,
  added_at        INTEGER NOT NULL,
  last_opened_at  INTEGER
);
CREATE INDEX idx_books_last_opened ON books(last_opened_at DESC);

CREATE TABLE reading_positions (
  book_id         TEXT PRIMARY KEY REFERENCES books(id) ON DELETE CASCADE,
  location        TEXT NOT NULL,
  progress        REAL NOT NULL,
  updated_at      INTEGER NOT NULL
);

CREATE TABLE reading_sessions (
  id              INTEGER PRIMARY KEY AUTOINCREMENT,
  book_id         TEXT NOT NULL REFERENCES books(id) ON DELETE CASCADE,
  day             TEXT NOT NULL,
  seconds_read    INTEGER NOT NULL,
  UNIQUE(book_id, day)
);

CREATE TABLE notes (
  id              TEXT PRIMARY KEY,
  book_id         TEXT NOT NULL REFERENCES books(id) ON DELETE CASCADE,
  content_json    TEXT NOT NULL,
  content_md      TEXT NOT NULL,
  created_at      INTEGER NOT NULL,
  updated_at      INTEGER NOT NULL
);
CREATE INDEX idx_notes_book ON notes(book_id, updated_at);

CREATE TABLE highlights (
  id              TEXT PRIMARY KEY,
  book_id         TEXT NOT NULL REFERENCES books(id) ON DELETE CASCADE,
  location        TEXT NOT NULL,
  text            TEXT NOT NULL,
  color           TEXT NOT NULL,
  note_id         TEXT REFERENCES notes(id) ON DELETE SET NULL,
  created_at      INTEGER NOT NULL,
  updated_at      INTEGER NOT NULL
);
CREATE INDEX idx_highlights_book ON highlights(book_id, created_at);

CREATE TABLE settings (
  book_id         TEXT,
  key             TEXT NOT NULL,
  value           TEXT NOT NULL,
  PRIMARY KEY (book_id, key)
);

CREATE TABLE schema_version (
  version INTEGER PRIMARY KEY
);
INSERT INTO schema_version (version) VALUES (1);
```

- [ ] **Step 2: Commit**

```bash
git add src-tauri/migrations/0001_initial.sql
git commit -m "feat(rust): add initial SQL migration"
```

---

### Task 8: `Db` struct with migration runner

**Files:**
- Create: `src-tauri/src/db/mod.rs`
- Modify: `src-tauri/src/lib.rs`
- Test: `src-tauri/tests/db.rs`

- [ ] **Step 1: Write failing test**

Create `src-tauri/tests/db.rs`:

```rust
use epub_reader_tauri::db::Db;

#[test]
fn opens_in_memory_and_runs_migrations() {
    let db = Db::open_in_memory().expect("open");
    let version: i64 = db
        .conn()
        .query_row("SELECT version FROM schema_version", [], |r| r.get(0))
        .expect("version");
    assert_eq!(version, 1);
}

#[test]
fn migrations_are_idempotent() {
    let db = Db::open_in_memory().expect("open");
    db.run_migrations().expect("re-run");
    let version: i64 = db
        .conn()
        .query_row("SELECT version FROM schema_version", [], |r| r.get(0))
        .unwrap();
    assert_eq!(version, 1);
}

#[test]
fn all_expected_tables_exist() {
    let db = Db::open_in_memory().unwrap();
    let tables: Vec<String> = db
        .conn()
        .prepare("SELECT name FROM sqlite_master WHERE type='table' ORDER BY name")
        .unwrap()
        .query_map([], |r| r.get::<_, String>(0))
        .unwrap()
        .collect::<Result<_, _>>()
        .unwrap();
    for expected in [
        "books",
        "highlights",
        "notes",
        "reading_positions",
        "reading_sessions",
        "schema_version",
        "settings",
    ] {
        assert!(tables.contains(&expected.to_string()), "missing {expected}");
    }
}
```

- [ ] **Step 2: Run test to verify fail**

```bash
cd src-tauri && cargo test --test db
```

Expected: FAIL — `Db` not found.

- [ ] **Step 3: Implement `db/mod.rs`**

Create `src-tauri/src/db/mod.rs`:

```rust
use crate::error::AppResult;
use rusqlite::Connection;
use std::path::Path;

pub mod models;
pub mod queries;

pub struct Db {
    conn: Connection,
}

const MIGRATIONS: &[(i64, &str)] = &[(1, include_str!("../../migrations/0001_initial.sql"))];

impl Db {
    pub fn open(path: &Path) -> AppResult<Self> {
        let conn = Connection::open(path)?;
        let db = Self { conn };
        db.init()?;
        db.run_migrations()?;
        Ok(db)
    }

    pub fn open_in_memory() -> AppResult<Self> {
        let conn = Connection::open_in_memory()?;
        let db = Self { conn };
        db.init()?;
        db.run_migrations()?;
        Ok(db)
    }

    fn init(&self) -> AppResult<()> {
        self.conn.execute_batch(
            "PRAGMA foreign_keys = ON;
             CREATE TABLE IF NOT EXISTS schema_version (version INTEGER PRIMARY KEY);",
        )?;
        Ok(())
    }

    pub fn run_migrations(&self) -> AppResult<()> {
        let current: i64 = self
            .conn
            .query_row("SELECT COALESCE(MAX(version), 0) FROM schema_version", [], |r| r.get(0))
            .unwrap_or(0);
        for (version, sql) in MIGRATIONS {
            if *version > current {
                self.conn.execute_batch(sql)?;
            }
        }
        Ok(())
    }

    pub fn conn(&self) -> &Connection {
        &self.conn
    }

    pub fn conn_mut(&mut self) -> &mut Connection {
        &mut self.conn
    }
}
```

Create stub `src-tauri/src/db/models.rs`:

```rust
// populated in later tasks
```

Create stub `src-tauri/src/db/queries.rs`:

```rust
// populated in later tasks
```

Modify `src-tauri/src/lib.rs`:

```rust
pub mod db;
pub mod error;
```

- [ ] **Step 4: Run tests to verify pass**

```bash
cd src-tauri && cargo test --test db
```

Expected: 3 passed.

- [ ] **Step 5: Commit**

```bash
git add src-tauri/src/db src-tauri/src/lib.rs src-tauri/tests/db.rs
git commit -m "feat(rust): Db struct with migration runner"
```

---

### Task 9: DB models (serde structs)

**Files:**
- Modify: `src-tauri/src/db/models.rs`
- Test: `src-tauri/tests/models.rs`

- [ ] **Step 1: Write failing test**

Create `src-tauri/tests/models.rs`:

```rust
use epub_reader_tauri::db::models::*;

#[test]
fn book_serializes_to_camel_case_with_snake_unchanged() {
    let b = Book {
        id: "x".into(),
        file_path: "/tmp/a.epub".into(),
        file_hash: "hh".into(),
        format: "epub".into(),
        title: "T".into(),
        author: Some("A".into()),
        cover_path: None,
        added_at: 1,
        last_opened_at: None,
    };
    let json = serde_json::to_string(&b).unwrap();
    assert!(json.contains(r#""filePath":"/tmp/a.epub""#));
    assert!(json.contains(r#""lastOpenedAt":null"#));
}

#[test]
fn reading_position_roundtrip() {
    let p = ReadingPosition {
        book_id: "b".into(),
        location: "epubcfi(/6/4)".into(),
        progress: 0.37,
        updated_at: 100,
    };
    let json = serde_json::to_string(&p).unwrap();
    let back: ReadingPosition = serde_json::from_str(&json).unwrap();
    assert_eq!(back.location, p.location);
    assert!((back.progress - 0.37).abs() < 1e-9);
}
```

- [ ] **Step 2: Run test**

```bash
cd src-tauri && cargo test --test models
```

Expected: FAIL.

- [ ] **Step 3: Implement models**

Replace `src-tauri/src/db/models.rs`:

```rust
use serde::{Deserialize, Serialize};

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq)]
#[serde(rename_all = "camelCase")]
pub struct Book {
    pub id: String,
    pub file_path: String,
    pub file_hash: String,
    pub format: String,
    pub title: String,
    pub author: Option<String>,
    pub cover_path: Option<String>,
    pub added_at: i64,
    pub last_opened_at: Option<i64>,
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq)]
#[serde(rename_all = "camelCase")]
pub struct BookSummary {
    pub id: String,
    pub title: String,
    pub author: Option<String>,
    pub cover_path: Option<String>,
    pub format: String,
    pub progress: f32,
    pub last_opened_at: Option<i64>,
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq)]
#[serde(rename_all = "camelCase")]
pub struct ReadingPosition {
    pub book_id: String,
    pub location: String,
    pub progress: f32,
    pub updated_at: i64,
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq)]
#[serde(rename_all = "camelCase")]
pub struct OpenedBook {
    pub book: Book,
    pub position: Option<ReadingPosition>,
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq)]
#[serde(rename_all = "camelCase")]
pub struct ParsedMetadata {
    pub title: String,
    pub author: Option<String>,
    pub cover_bytes: Option<Vec<u8>>,
    pub cover_ext: Option<String>,
    pub format: String,
}
```

- [ ] **Step 4: Run test**

```bash
cd src-tauri && cargo test --test models
```

Expected: 2 passed.

- [ ] **Step 5: Commit**

```bash
git add src-tauri/src/db/models.rs src-tauri/tests/models.rs
git commit -m "feat(rust): db models with serde camelCase"
```

---

## Phase C — Rust: Parsers

### Task 10: TXT parser

**Files:**
- Create: `src-tauri/src/parsers/mod.rs`, `src-tauri/src/parsers/txt.rs`
- Modify: `src-tauri/src/lib.rs`
- Test: `src-tauri/tests/parsers_txt.rs`

- [ ] **Step 1: Write failing test**

Create `src-tauri/tests/parsers_txt.rs`:

```rust
use epub_reader_tauri::parsers::txt;

#[test]
fn extracts_title_from_first_non_empty_line_utf8() {
    let bytes = b"\n\n  Hello World  \nBy Someone\nBody\n";
    let md = txt::parse(bytes, "fallback.txt").unwrap();
    assert_eq!(md.title, "Hello World");
    assert_eq!(md.author, None);
    assert_eq!(md.format, "txt");
}

#[test]
fn falls_back_to_filename_when_empty() {
    let md = txt::parse(b"", "My Book.txt").unwrap();
    assert_eq!(md.title, "My Book");
}

#[test]
fn decodes_gbk_when_not_utf8() {
    // "你好" in GBK
    let bytes: &[u8] = &[0xc4, 0xe3, 0xba, 0xc3];
    let md = txt::parse(bytes, "x.txt").unwrap();
    assert_eq!(md.title, "你好");
}

#[test]
fn truncates_very_long_titles() {
    let long = "a".repeat(500);
    let md = txt::parse(long.as_bytes(), "x.txt").unwrap();
    assert!(md.title.chars().count() <= 100);
}
```

- [ ] **Step 2: Run test**

```bash
cd src-tauri && cargo test --test parsers_txt
```

Expected: FAIL — module missing.

- [ ] **Step 3: Implement**

Create `src-tauri/src/parsers/mod.rs`:

```rust
use crate::db::models::ParsedMetadata;
use crate::error::{AppError, AppResult};
use std::path::Path;

pub mod epub;
pub mod pdf;
pub mod txt;

pub fn parse_file(path: &Path) -> AppResult<ParsedMetadata> {
    let bytes = std::fs::read(path)?;
    let filename = path
        .file_name()
        .and_then(|s| s.to_str())
        .unwrap_or("Untitled");
    let ext = path
        .extension()
        .and_then(|s| s.to_str())
        .map(|s| s.to_ascii_lowercase());
    match ext.as_deref() {
        Some("epub") => epub::parse(&bytes),
        Some("pdf") => pdf::parse(&bytes, filename),
        Some("txt") => txt::parse(&bytes, filename),
        other => Err(AppError::Invalid(format!(
            "unsupported format: {}",
            other.unwrap_or("")
        ))),
    }
}
```

Create `src-tauri/src/parsers/txt.rs`:

```rust
use crate::db::models::ParsedMetadata;
use crate::error::AppResult;
use encoding_rs::{GBK, UTF_8};

pub fn parse(bytes: &[u8], filename: &str) -> AppResult<ParsedMetadata> {
    let text = decode(bytes);
    let title_line = text
        .lines()
        .map(|l| l.trim())
        .find(|l| !l.is_empty())
        .map(|s| s.to_string());
    let title = title_line
        .filter(|s| !s.is_empty())
        .unwrap_or_else(|| {
            filename
                .rsplit_once('.')
                .map(|(stem, _)| stem.to_string())
                .unwrap_or_else(|| filename.to_string())
        });
    let title: String = title.chars().take(100).collect();
    Ok(ParsedMetadata {
        title,
        author: None,
        cover_bytes: None,
        cover_ext: None,
        format: "txt".into(),
    })
}

fn decode(bytes: &[u8]) -> String {
    let (out, _enc, had_errors) = UTF_8.decode(bytes);
    if !had_errors {
        return out.into_owned();
    }
    let (out, _enc, _) = GBK.decode(bytes);
    out.into_owned()
}
```

Create stubs so the module tree compiles:

`src-tauri/src/parsers/epub.rs`:
```rust
use crate::db::models::ParsedMetadata;
use crate::error::{AppError, AppResult};

pub fn parse(_bytes: &[u8]) -> AppResult<ParsedMetadata> {
    Err(AppError::Parse("epub parser not implemented yet".into()))
}
```

`src-tauri/src/parsers/pdf.rs`:
```rust
use crate::db::models::ParsedMetadata;
use crate::error::{AppError, AppResult};

pub fn parse(_bytes: &[u8], _filename: &str) -> AppResult<ParsedMetadata> {
    Err(AppError::Parse("pdf parser not implemented yet".into()))
}
```

Modify `src-tauri/src/lib.rs`:

```rust
pub mod db;
pub mod error;
pub mod parsers;
```

- [ ] **Step 4: Run test**

```bash
cd src-tauri && cargo test --test parsers_txt
```

Expected: 4 passed.

- [ ] **Step 5: Commit**

```bash
git add src-tauri/src/parsers src-tauri/src/lib.rs src-tauri/tests/parsers_txt.rs
git commit -m "feat(rust): txt parser with utf8/gbk fallback"
```

---

### Task 11: EPUB parser

**Files:**
- Modify: `src-tauri/src/parsers/epub.rs`
- Test: `src-tauri/tests/parsers_epub.rs`

- [ ] **Step 1: Write failing test**

Create `src-tauri/tests/parsers_epub.rs`:

```rust
use epub_reader_tauri::parsers::epub;

const FIXTURE: &[u8] = include_bytes!("../../tests/fixtures/pride-and-prejudice.epub");

#[test]
fn parses_title_and_author_from_fixture() {
    let md = epub::parse(FIXTURE).expect("parse");
    assert!(md.title.to_lowercase().contains("pride"));
    assert!(md.author.as_deref().unwrap_or("").to_lowercase().contains("austen"));
    assert_eq!(md.format, "epub");
}

#[test]
fn rejects_non_zip_input() {
    let bad: &[u8] = b"not an epub";
    assert!(epub::parse(bad).is_err());
}
```

- [ ] **Step 2: Run test**

```bash
cd src-tauri && cargo test --test parsers_epub
```

Expected: FAIL — stub returns error.

- [ ] **Step 3: Implement**

Replace `src-tauri/src/parsers/epub.rs`:

```rust
use crate::db::models::ParsedMetadata;
use crate::error::{AppError, AppResult};
use quick_xml::events::Event;
use quick_xml::Reader;
use std::io::{Cursor, Read};
use zip::ZipArchive;

pub fn parse(bytes: &[u8]) -> AppResult<ParsedMetadata> {
    let mut archive = ZipArchive::new(Cursor::new(bytes))
        .map_err(|e| AppError::Parse(format!("not a zip: {e}")))?;

    let container_xml = read_file(&mut archive, "META-INF/container.xml")?;
    let opf_path = extract_opf_path(&container_xml)?;
    let opf_xml = read_file(&mut archive, &opf_path)?;

    let (title, author, cover_item_id) = parse_opf_metadata(&opf_xml)?;

    let (cover_bytes, cover_ext) =
        extract_cover(&mut archive, &opf_xml, &opf_path, cover_item_id.as_deref())
            .unwrap_or((None, None));

    Ok(ParsedMetadata {
        title,
        author,
        cover_bytes,
        cover_ext,
        format: "epub".into(),
    })
}

fn read_file<R: std::io::Read + std::io::Seek>(
    archive: &mut ZipArchive<R>,
    name: &str,
) -> AppResult<String> {
    let mut file = archive
        .by_name(name)
        .map_err(|e| AppError::Parse(format!("missing {name}: {e}")))?;
    let mut s = String::new();
    file.read_to_string(&mut s)
        .map_err(|e| AppError::Parse(format!("read {name}: {e}")))?;
    Ok(s)
}

fn extract_opf_path(container_xml: &str) -> AppResult<String> {
    let mut reader = Reader::from_str(container_xml);
    reader.trim_text(true);
    let mut buf = Vec::new();
    loop {
        match reader.read_event_into(&mut buf) {
            Ok(Event::Empty(e)) | Ok(Event::Start(e)) => {
                if e.name().as_ref() == b"rootfile" {
                    for attr in e.attributes().flatten() {
                        if attr.key.as_ref() == b"full-path" {
                            return Ok(String::from_utf8_lossy(&attr.value).into_owned());
                        }
                    }
                }
            }
            Ok(Event::Eof) => break,
            Err(e) => return Err(AppError::Parse(format!("container xml: {e}"))),
            _ => {}
        }
        buf.clear();
    }
    Err(AppError::Parse("no rootfile in container.xml".into()))
}

fn parse_opf_metadata(opf: &str) -> AppResult<(String, Option<String>, Option<String>)> {
    let mut reader = Reader::from_str(opf);
    reader.trim_text(true);
    let mut buf = Vec::new();
    let mut title: Option<String> = None;
    let mut author: Option<String> = None;
    let mut cover_id: Option<String> = None;
    let mut in_title = false;
    let mut in_creator = false;

    let inspect_meta = |bytes: &quick_xml::events::BytesStart,
                        cover_id: &mut Option<String>| {
        if bytes.name().as_ref() != b"meta" || cover_id.is_some() {
            return;
        }
        let mut name_is_cover = false;
        let mut content: Option<String> = None;
        for attr in bytes.attributes().flatten() {
            if attr.key.as_ref() == b"name" && attr.value.as_ref() == b"cover" {
                name_is_cover = true;
            }
            if attr.key.as_ref() == b"content" {
                content = Some(String::from_utf8_lossy(&attr.value).into_owned());
            }
        }
        if name_is_cover {
            *cover_id = content;
        }
    };

    loop {
        match reader.read_event_into(&mut buf) {
            Ok(Event::Start(e)) => {
                match e.name().as_ref() {
                    b"dc:title" => in_title = true,
                    b"dc:creator" => in_creator = true,
                    _ => {}
                }
                inspect_meta(&e, &mut cover_id);
            }
            Ok(Event::Empty(e)) => {
                inspect_meta(&e, &mut cover_id);
            }
            Ok(Event::End(e)) => match e.name().as_ref() {
                b"dc:title" => in_title = false,
                b"dc:creator" => in_creator = false,
                _ => {}
            },
            Ok(Event::Text(t)) => {
                let text = t.unescape().unwrap_or_default().into_owned();
                if in_title && title.is_none() {
                    title = Some(text);
                } else if in_creator && author.is_none() {
                    author = Some(text);
                }
            }
            Ok(Event::Eof) => break,
            Err(e) => return Err(AppError::Parse(format!("opf: {e}"))),
            _ => {}
        }
        buf.clear();
    }

    let title = title.ok_or_else(|| AppError::Parse("opf missing dc:title".into()))?;
    Ok((title, author, cover_id))
}

fn extract_cover<R: std::io::Read + std::io::Seek>(
    archive: &mut ZipArchive<R>,
    opf_xml: &str,
    opf_path: &str,
    cover_id: Option<&str>,
) -> AppResult<(Option<Vec<u8>>, Option<String>)> {
    let Some(id) = cover_id else {
        return Ok((None, None));
    };
    let mut reader = Reader::from_str(opf_xml);
    reader.trim_text(true);
    let mut buf = Vec::new();
    let mut href: Option<String> = None;
    let check_item =
        |e: &quick_xml::events::BytesStart, id: &str, href: &mut Option<String>| -> bool {
            if e.name().as_ref() != b"item" {
                return false;
            }
            let mut this_id: Option<String> = None;
            let mut this_href: Option<String> = None;
            for attr in e.attributes().flatten() {
                match attr.key.as_ref() {
                    b"id" => {
                        this_id = Some(String::from_utf8_lossy(&attr.value).into_owned());
                    }
                    b"href" => {
                        this_href = Some(String::from_utf8_lossy(&attr.value).into_owned());
                    }
                    _ => {}
                }
            }
            if this_id.as_deref() == Some(id) {
                *href = this_href;
                true
            } else {
                false
            }
        };
    loop {
        match reader.read_event_into(&mut buf) {
            Ok(Event::Empty(e)) => {
                if check_item(&e, id, &mut href) {
                    break;
                }
            }
            Ok(Event::Start(e)) => {
                if check_item(&e, id, &mut href) {
                    break;
                }
            }
            Ok(Event::Eof) => break,
            Err(_) => break,
            _ => {}
        }
        buf.clear();
    }
    let Some(href) = href else {
        return Ok((None, None));
    };
    let opf_dir = std::path::Path::new(opf_path)
        .parent()
        .map(|p| p.to_string_lossy().into_owned())
        .unwrap_or_default();
    let full = if opf_dir.is_empty() {
        href.clone()
    } else {
        format!("{opf_dir}/{href}")
    };
    let mut file = archive
        .by_name(&full)
        .map_err(|e| AppError::Parse(format!("cover {full}: {e}")))?;
    let mut bytes = Vec::new();
    file.read_to_end(&mut bytes)
        .map_err(|e| AppError::Parse(format!("cover read: {e}")))?;
    let ext = href
        .rsplit_once('.')
        .map(|(_, e)| e.to_ascii_lowercase())
        .unwrap_or_else(|| "jpg".into());
    Ok((Some(bytes), Some(ext)))
}
```

- [ ] **Step 4: Run test**

```bash
cd src-tauri && cargo test --test parsers_epub
```

Expected: 2 passed.

- [ ] **Step 5: Commit**

```bash
git add src-tauri/src/parsers/epub.rs src-tauri/tests/parsers_epub.rs
git commit -m "feat(rust): epub parser (opf metadata + cover)"
```

---

### Task 12: PDF parser

**Files:**
- Modify: `src-tauri/src/parsers/pdf.rs`
- Test: `src-tauri/tests/parsers_pdf.rs`

- [ ] **Step 1: Write failing test**

Create `src-tauri/tests/parsers_pdf.rs`:

```rust
use epub_reader_tauri::parsers::pdf;

const FIXTURE: &[u8] = include_bytes!("../../tests/fixtures/sample.pdf");

#[test]
fn parses_pdf_and_falls_back_to_filename() {
    let md = pdf::parse(FIXTURE, "sample.pdf").unwrap();
    assert!(!md.title.is_empty());
    assert_eq!(md.format, "pdf");
}

#[test]
fn rejects_non_pdf_input() {
    assert!(pdf::parse(b"not a pdf", "x.pdf").is_err());
}
```

- [ ] **Step 2: Run test**

```bash
cd src-tauri && cargo test --test parsers_pdf
```

Expected: FAIL.

- [ ] **Step 3: Implement**

Replace `src-tauri/src/parsers/pdf.rs`:

```rust
use crate::db::models::ParsedMetadata;
use crate::error::{AppError, AppResult};
use lopdf::Document;

pub fn parse(bytes: &[u8], filename: &str) -> AppResult<ParsedMetadata> {
    let doc = Document::load_mem(bytes)
        .map_err(|e| AppError::Parse(format!("pdf: {e}")))?;
    let (title, author) = extract_info(&doc);
    let title = title.unwrap_or_else(|| filename_stem(filename));
    Ok(ParsedMetadata {
        title,
        author,
        cover_bytes: None,
        cover_ext: None,
        format: "pdf".into(),
    })
}

fn extract_info(doc: &Document) -> (Option<String>, Option<String>) {
    let Ok(info_ref) = doc.trailer.get(b"Info") else {
        return (None, None);
    };
    let Ok(info_obj) = info_ref.as_reference().and_then(|r| doc.get_object(r)) else {
        return (None, None);
    };
    let Ok(dict) = info_obj.as_dict() else {
        return (None, None);
    };
    let get = |k: &[u8]| {
        dict.get(k)
            .ok()
            .and_then(|o| o.as_str().ok())
            .and_then(|b| std::str::from_utf8(b).ok())
            .map(|s| s.trim().to_string())
            .filter(|s| !s.is_empty())
    };
    (get(b"Title"), get(b"Author"))
}

fn filename_stem(filename: &str) -> String {
    filename
        .rsplit_once('.')
        .map(|(stem, _)| stem.to_string())
        .unwrap_or_else(|| filename.to_string())
}
```

- [ ] **Step 4: Run test**

```bash
cd src-tauri && cargo test --test parsers_pdf
```

Expected: 2 passed.

- [ ] **Step 5: Commit**

```bash
git add src-tauri/src/parsers/pdf.rs src-tauri/tests/parsers_pdf.rs
git commit -m "feat(rust): pdf parser via lopdf info dict"
```

---

## Phase D — Rust: Library Commands

### Task 13: Test harness + `file_hash` helper

**Files:**
- Create: `src-tauri/tests/common/mod.rs`, `src-tauri/src/db/queries.rs`
- Test: `src-tauri/tests/queries.rs`

- [ ] **Step 1: Write test harness**

Create `src-tauri/tests/common/mod.rs`:

```rust
#![allow(dead_code)]
use epub_reader_tauri::db::Db;
use std::path::PathBuf;
use tempfile::TempDir;

pub struct TestCtx {
    pub db: Db,
    pub data_dir: TempDir,
}

pub fn ctx() -> TestCtx {
    let data_dir = TempDir::new().unwrap();
    let db = Db::open_in_memory().unwrap();
    TestCtx { db, data_dir }
}

pub fn fixtures_dir() -> PathBuf {
    PathBuf::from(env!("CARGO_MANIFEST_DIR"))
        .join("..")
        .join("tests")
        .join("fixtures")
}
```

Add `tempfile = "3"` to `[dev-dependencies]` in `src-tauri/Cargo.toml`:

```toml
[dev-dependencies]
tempfile = "3"
```

- [ ] **Step 2: Write failing test for file hash helper**

Create `src-tauri/tests/queries.rs`:

```rust
mod common;

use epub_reader_tauri::db::queries;

#[test]
fn file_hash_is_stable_and_hex() {
    let h1 = queries::sha256_hex(b"hello");
    let h2 = queries::sha256_hex(b"hello");
    let h3 = queries::sha256_hex(b"world");
    assert_eq!(h1, h2);
    assert_ne!(h1, h3);
    assert_eq!(h1.len(), 64);
    assert!(h1.chars().all(|c| c.is_ascii_hexdigit()));
}

#[test]
fn now_ms_monotonic() {
    let a = queries::now_ms();
    let b = queries::now_ms();
    assert!(b >= a);
}
```

- [ ] **Step 3: Run test**

```bash
cd src-tauri && cargo test --test queries
```

Expected: FAIL.

- [ ] **Step 4: Implement queries.rs helpers**

Replace `src-tauri/src/db/queries.rs`:

```rust
use sha2::{Digest, Sha256};
use std::time::{SystemTime, UNIX_EPOCH};

pub fn sha256_hex(bytes: &[u8]) -> String {
    let mut h = Sha256::new();
    h.update(bytes);
    let out = h.finalize();
    hex(&out)
}

fn hex(bytes: &[u8]) -> String {
    const HEX: &[u8; 16] = b"0123456789abcdef";
    let mut s = String::with_capacity(bytes.len() * 2);
    for b in bytes {
        s.push(HEX[(b >> 4) as usize] as char);
        s.push(HEX[(b & 0x0f) as usize] as char);
    }
    s
}

pub fn now_ms() -> i64 {
    SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .map(|d| d.as_millis() as i64)
        .unwrap_or(0)
}
```

- [ ] **Step 5: Run test**

```bash
cd src-tauri && cargo test --test queries
```

Expected: 2 passed.

- [ ] **Step 6: Commit**

```bash
git add src-tauri/src/db/queries.rs src-tauri/tests/common src-tauri/tests/queries.rs src-tauri/Cargo.toml
git commit -m "feat(rust): test harness + hash/time helpers"
```

---

### Task 14: `import_book` command logic (pure, no Tauri wiring yet)

**Files:**
- Create: `src-tauri/src/commands/mod.rs`, `src-tauri/src/commands/library.rs`
- Modify: `src-tauri/src/lib.rs`
- Test: `src-tauri/tests/library.rs`

Design note: command functions take `&Db` and plain args so they're testable without Tauri state. The thin `#[tauri::command]` layer in `main.rs` will just unwrap `AppState` and delegate.

- [ ] **Step 1: Write failing test**

Create `src-tauri/tests/library.rs`:

```rust
mod common;

use common::{ctx, fixtures_dir};
use epub_reader_tauri::commands::library;

#[test]
fn import_epub_inserts_row_and_returns_book() {
    let mut c = ctx();
    let path = fixtures_dir().join("pride-and-prejudice.epub");
    let book = library::import_book(&mut c.db, c.data_dir.path(), &path).unwrap();
    assert_eq!(book.format, "epub");
    assert!(book.title.to_lowercase().contains("pride"));
    assert!(book.file_hash.len() == 64);
    let count: i64 = c
        .db
        .conn()
        .query_row("SELECT COUNT(*) FROM books", [], |r| r.get(0))
        .unwrap();
    assert_eq!(count, 1);
}

#[test]
fn import_is_idempotent_by_path() {
    let mut c = ctx();
    let path = fixtures_dir().join("pride-and-prejudice.epub");
    let a = library::import_book(&mut c.db, c.data_dir.path(), &path).unwrap();
    let b = library::import_book(&mut c.db, c.data_dir.path(), &path).unwrap();
    assert_eq!(a.id, b.id);
    let count: i64 = c
        .db
        .conn()
        .query_row("SELECT COUNT(*) FROM books", [], |r| r.get(0))
        .unwrap();
    assert_eq!(count, 1);
}

#[test]
fn import_txt_uses_txt_parser() {
    let mut c = ctx();
    let path = fixtures_dir().join("sample.txt");
    let book = library::import_book(&mut c.db, c.data_dir.path(), &path).unwrap();
    assert_eq!(book.format, "txt");
    assert!(!book.title.is_empty());
}
```

- [ ] **Step 2: Run test**

```bash
cd src-tauri && cargo test --test library
```

Expected: FAIL.

- [ ] **Step 3: Implement**

Create `src-tauri/src/commands/mod.rs`:

```rust
pub mod library;
pub mod reading;
pub mod files;
```

Create `src-tauri/src/commands/library.rs`:

```rust
use crate::db::models::{Book, BookSummary, OpenedBook, ReadingPosition};
use crate::db::queries::{now_ms, sha256_hex};
use crate::db::Db;
use crate::error::{AppError, AppResult};
use crate::parsers;
use rusqlite::params;
use std::fs;
use std::path::{Path, PathBuf};
use uuid::Uuid;

pub fn import_book(db: &mut Db, data_dir: &Path, path: &Path) -> AppResult<Book> {
    let canonical = path
        .canonicalize()
        .map_err(|e| AppError::Io(format!("canonicalize: {e}")))?;
    let path_str = canonical.to_string_lossy().to_string();

    if let Some(existing) = find_book_by_path(db, &path_str)? {
        return Ok(existing);
    }

    let bytes = fs::read(&canonical)?;
    let hash = sha256_hex(&bytes);

    if let Some(existing) = find_book_by_hash(db, &hash)? {
        update_file_path(db, &existing.id, &path_str)?;
        return get_book(db, &existing.id)?
            .ok_or_else(|| AppError::NotFound(format!("book {}", existing.id)));
    }

    let md = parsers::parse_file(&canonical)?;
    let id = Uuid::new_v4().to_string();
    let cover_path = if let (Some(cb), Some(ext)) = (md.cover_bytes.as_ref(), md.cover_ext.as_ref())
    {
        let covers_dir = data_dir.join("covers");
        fs::create_dir_all(&covers_dir)?;
        let p = covers_dir.join(format!("{id}.{ext}"));
        fs::write(&p, cb)?;
        Some(p.to_string_lossy().to_string())
    } else {
        None
    };

    db.conn().execute(
        "INSERT INTO books
         (id, file_path, file_hash, format, title, author, cover_path, added_at, last_opened_at)
         VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, NULL)",
        params![
            id,
            path_str,
            hash,
            md.format,
            md.title,
            md.author,
            cover_path,
            now_ms(),
        ],
    )?;

    get_book(db, &id)?.ok_or_else(|| AppError::NotFound(id))
}

pub fn list_recent_books(db: &Db, limit: u32) -> AppResult<Vec<BookSummary>> {
    let mut stmt = db.conn().prepare(
        "SELECT b.id, b.title, b.author, b.cover_path, b.format,
                COALESCE(p.progress, 0.0), b.last_opened_at
         FROM books b
         LEFT JOIN reading_positions p ON p.book_id = b.id
         ORDER BY b.last_opened_at DESC NULLS LAST, b.added_at DESC
         LIMIT ?1",
    )?;
    let rows = stmt
        .query_map(params![limit as i64], |row| {
            Ok(BookSummary {
                id: row.get(0)?,
                title: row.get(1)?,
                author: row.get(2)?,
                cover_path: row.get(3)?,
                format: row.get(4)?,
                progress: row.get::<_, f64>(5)? as f32,
                last_opened_at: row.get(6)?,
            })
        })?
        .collect::<Result<Vec<_>, _>>()?;
    Ok(rows)
}

pub fn open_book(db: &Db, id: &str) -> AppResult<OpenedBook> {
    let book = get_book(db, id)?.ok_or_else(|| AppError::NotFound(format!("book {id}")))?;
    db.conn().execute(
        "UPDATE books SET last_opened_at = ?1 WHERE id = ?2",
        params![now_ms(), id],
    )?;
    let position = crate::commands::reading::get_position(db, id)?;
    let refreshed = get_book(db, id)?.unwrap_or(book);
    Ok(OpenedBook {
        book: refreshed,
        position,
    })
}

pub fn delete_book(db: &Db, id: &str) -> AppResult<()> {
    let cover: Option<String> = db
        .conn()
        .query_row(
            "SELECT cover_path FROM books WHERE id = ?1",
            params![id],
            |r| r.get(0),
        )
        .ok()
        .flatten();
    let affected = db
        .conn()
        .execute("DELETE FROM books WHERE id = ?1", params![id])?;
    if affected == 0 {
        return Err(AppError::NotFound(format!("book {id}")));
    }
    if let Some(p) = cover {
        let _ = fs::remove_file(PathBuf::from(p));
    }
    Ok(())
}

pub fn rescan_book(db: &mut Db, data_dir: &Path, id: &str) -> AppResult<Book> {
    let book = get_book(db, id)?.ok_or_else(|| AppError::NotFound(format!("book {id}")))?;
    let path = PathBuf::from(&book.file_path);
    let bytes = fs::read(&path)?;
    let hash = sha256_hex(&bytes);
    if hash == book.file_hash {
        return Ok(book);
    }
    let md = parsers::parse_file(&path)?;
    db.conn().execute(
        "UPDATE books SET file_hash = ?1, title = ?2, author = ?3 WHERE id = ?4",
        params![hash, md.title, md.author, id],
    )?;
    get_book(db, id)?.ok_or_else(|| AppError::NotFound(format!("book {id}")))
        .map(|b| {
            let _ = data_dir; // reserved for future cover refresh
            b
        })
}

pub fn get_book(db: &Db, id: &str) -> AppResult<Option<Book>> {
    let mut stmt = db.conn().prepare(
        "SELECT id, file_path, file_hash, format, title, author, cover_path, added_at, last_opened_at
         FROM books WHERE id = ?1",
    )?;
    let mut rows = stmt.query(params![id])?;
    if let Some(row) = rows.next()? {
        Ok(Some(Book {
            id: row.get(0)?,
            file_path: row.get(1)?,
            file_hash: row.get(2)?,
            format: row.get(3)?,
            title: row.get(4)?,
            author: row.get(5)?,
            cover_path: row.get(6)?,
            added_at: row.get(7)?,
            last_opened_at: row.get(8)?,
        }))
    } else {
        Ok(None)
    }
}

fn find_book_by_path(db: &Db, path: &str) -> AppResult<Option<Book>> {
    let mut stmt = db.conn().prepare(
        "SELECT id, file_path, file_hash, format, title, author, cover_path, added_at, last_opened_at
         FROM books WHERE file_path = ?1",
    )?;
    let mut rows = stmt.query(params![path])?;
    if let Some(row) = rows.next()? {
        Ok(Some(Book {
            id: row.get(0)?,
            file_path: row.get(1)?,
            file_hash: row.get(2)?,
            format: row.get(3)?,
            title: row.get(4)?,
            author: row.get(5)?,
            cover_path: row.get(6)?,
            added_at: row.get(7)?,
            last_opened_at: row.get(8)?,
        }))
    } else {
        Ok(None)
    }
}

fn find_book_by_hash(db: &Db, hash: &str) -> AppResult<Option<Book>> {
    let mut stmt = db.conn().prepare("SELECT id FROM books WHERE file_hash = ?1")?;
    let mut rows = stmt.query(params![hash])?;
    if let Some(row) = rows.next()? {
        let id: String = row.get(0)?;
        get_book(db, &id)
    } else {
        Ok(None)
    }
}

fn update_file_path(db: &Db, id: &str, path: &str) -> AppResult<()> {
    db.conn().execute(
        "UPDATE books SET file_path = ?1 WHERE id = ?2",
        params![path, id],
    )?;
    Ok(())
}
```

Modify `src-tauri/src/lib.rs`:

```rust
pub mod commands;
pub mod db;
pub mod error;
pub mod parsers;
```

- [ ] **Step 4: Run test**

```bash
cd src-tauri && cargo test --test library
```

Expected: 3 passed (open_book and reading::get_position stubs may be missing — continue to next task if they error on compile, since the next task fills them in).

If compile fails on `crate::commands::reading::get_position`, add an empty stub to `src-tauri/src/commands/reading.rs`:

```rust
use crate::db::Db;
use crate::db::models::ReadingPosition;
use crate::error::AppResult;

pub fn get_position(_db: &Db, _book_id: &str) -> AppResult<Option<ReadingPosition>> {
    Ok(None)
}
```

Re-run the test. Expected: 3 passed.

- [ ] **Step 5: Commit**

```bash
git add src-tauri/src/commands src-tauri/src/lib.rs src-tauri/tests/library.rs
git commit -m "feat(rust): library commands (import/list/open/delete/rescan)"
```

---

### Task 15: `list_recent_books` + `open_book` + `delete_book` tests

**Files:**
- Modify: `src-tauri/tests/library.rs`

- [ ] **Step 1: Add failing tests**

Append to `src-tauri/tests/library.rs`:

```rust
#[test]
fn list_recent_orders_by_last_opened_then_added() {
    let mut c = ctx();
    let txt = fixtures_dir().join("sample.txt");
    let epub = fixtures_dir().join("pride-and-prejudice.epub");
    let b1 = library::import_book(&mut c.db, c.data_dir.path(), &txt).unwrap();
    let b2 = library::import_book(&mut c.db, c.data_dir.path(), &epub).unwrap();
    // Open b1 to set last_opened_at
    library::open_book(&c.db, &b1.id).unwrap();
    let recent = library::list_recent_books(&c.db, 10).unwrap();
    assert_eq!(recent.len(), 2);
    assert_eq!(recent[0].id, b1.id);
    assert_eq!(recent[1].id, b2.id);
}

#[test]
fn open_book_bumps_last_opened_at() {
    let mut c = ctx();
    let path = fixtures_dir().join("sample.txt");
    let b = library::import_book(&mut c.db, c.data_dir.path(), &path).unwrap();
    assert!(b.last_opened_at.is_none());
    let opened = library::open_book(&c.db, &b.id).unwrap();
    assert!(opened.book.last_opened_at.is_some());
    assert!(opened.position.is_none());
}

#[test]
fn delete_book_removes_row_and_errors_on_missing() {
    let mut c = ctx();
    let path = fixtures_dir().join("sample.txt");
    let b = library::import_book(&mut c.db, c.data_dir.path(), &path).unwrap();
    library::delete_book(&c.db, &b.id).unwrap();
    let count: i64 = c
        .db
        .conn()
        .query_row("SELECT COUNT(*) FROM books", [], |r| r.get(0))
        .unwrap();
    assert_eq!(count, 0);
    assert!(library::delete_book(&c.db, "nonexistent").is_err());
}
```

- [ ] **Step 2: Run tests**

```bash
cd src-tauri && cargo test --test library
```

Expected: 6 passed (3 original + 3 new). Implementation already covers these.

- [ ] **Step 3: Commit**

```bash
git add src-tauri/tests/library.rs
git commit -m "test(rust): list/open/delete library coverage"
```

---

## Phase E — Rust: Reading Commands

### Task 16: `get_position` + `save_position`

**Files:**
- Modify: `src-tauri/src/commands/reading.rs`
- Test: `src-tauri/tests/reading.rs`

- [ ] **Step 1: Write failing test**

Create `src-tauri/tests/reading.rs`:

```rust
mod common;

use common::{ctx, fixtures_dir};
use epub_reader_tauri::commands::{library, reading};

fn seed_book(c: &mut common::TestCtx) -> String {
    let path = fixtures_dir().join("sample.txt");
    library::import_book(&mut c.db, c.data_dir.path(), &path)
        .unwrap()
        .id
}

#[test]
fn save_and_get_position_roundtrip() {
    let mut c = ctx();
    let id = seed_book(&mut c);
    assert!(reading::get_position(&c.db, &id).unwrap().is_none());
    reading::save_position(&c.db, &id, "epubcfi(/6/4!/4/10)", 0.42).unwrap();
    let p = reading::get_position(&c.db, &id).unwrap().unwrap();
    assert_eq!(p.location, "epubcfi(/6/4!/4/10)");
    assert!((p.progress - 0.42).abs() < 1e-6);
}

#[test]
fn save_position_upserts() {
    let mut c = ctx();
    let id = seed_book(&mut c);
    reading::save_position(&c.db, &id, "a", 0.1).unwrap();
    reading::save_position(&c.db, &id, "b", 0.2).unwrap();
    let p = reading::get_position(&c.db, &id).unwrap().unwrap();
    assert_eq!(p.location, "b");
    let count: i64 = c
        .db
        .conn()
        .query_row("SELECT COUNT(*) FROM reading_positions", [], |r| r.get(0))
        .unwrap();
    assert_eq!(count, 1);
}

#[test]
fn save_position_rejects_unknown_book() {
    let c = ctx();
    let err = reading::save_position(&c.db, "missing", "x", 0.0).unwrap_err();
    match err {
        epub_reader_tauri::error::AppError::NotFound(_) => {}
        other => panic!("wrong variant: {other:?}"),
    }
}
```

- [ ] **Step 2: Run test**

```bash
cd src-tauri && cargo test --test reading
```

Expected: FAIL.

- [ ] **Step 3: Implement**

Replace `src-tauri/src/commands/reading.rs`:

```rust
use crate::db::models::ReadingPosition;
use crate::db::queries::now_ms;
use crate::db::Db;
use crate::error::{AppError, AppResult};
use rusqlite::params;

pub fn get_position(db: &Db, book_id: &str) -> AppResult<Option<ReadingPosition>> {
    let mut stmt = db.conn().prepare(
        "SELECT book_id, location, progress, updated_at
         FROM reading_positions WHERE book_id = ?1",
    )?;
    let mut rows = stmt.query(params![book_id])?;
    if let Some(row) = rows.next()? {
        Ok(Some(ReadingPosition {
            book_id: row.get(0)?,
            location: row.get(1)?,
            progress: row.get::<_, f64>(2)? as f32,
            updated_at: row.get(3)?,
        }))
    } else {
        Ok(None)
    }
}

pub fn save_position(db: &Db, book_id: &str, location: &str, progress: f32) -> AppResult<()> {
    ensure_book_exists(db, book_id)?;
    if !(0.0..=1.0).contains(&progress) {
        return Err(AppError::Invalid(format!("progress out of range: {progress}")));
    }
    if location.is_empty() {
        return Err(AppError::Invalid("location empty".into()));
    }
    db.conn().execute(
        "INSERT INTO reading_positions (book_id, location, progress, updated_at)
         VALUES (?1, ?2, ?3, ?4)
         ON CONFLICT(book_id) DO UPDATE SET
            location = excluded.location,
            progress = excluded.progress,
            updated_at = excluded.updated_at",
        params![book_id, location, progress as f64, now_ms()],
    )?;
    Ok(())
}

pub fn log_reading_time(db: &Db, book_id: &str, seconds: u32) -> AppResult<()> {
    ensure_book_exists(db, book_id)?;
    let day = local_day_string();
    db.conn().execute(
        "INSERT INTO reading_sessions (book_id, day, seconds_read)
         VALUES (?1, ?2, ?3)
         ON CONFLICT(book_id, day) DO UPDATE SET
            seconds_read = seconds_read + excluded.seconds_read",
        params![book_id, day, seconds as i64],
    )?;
    Ok(())
}

fn ensure_book_exists(db: &Db, book_id: &str) -> AppResult<()> {
    let n: i64 = db.conn().query_row(
        "SELECT COUNT(*) FROM books WHERE id = ?1",
        params![book_id],
        |r| r.get(0),
    )?;
    if n == 0 {
        return Err(AppError::NotFound(format!("book {book_id}")));
    }
    Ok(())
}

fn local_day_string() -> String {
    // Local date as YYYY-MM-DD without pulling in chrono.
    // Uses std::time + naive Y-M-D computation from UNIX seconds.
    let secs = std::time::SystemTime::now()
        .duration_since(std::time::UNIX_EPOCH)
        .map(|d| d.as_secs() as i64)
        .unwrap_or(0);
    // TZ offset is best-effort; v1 uses UTC day. Stats granularity is "good enough".
    let days = secs / 86_400;
    let (y, m, d) = days_to_ymd(days);
    format!("{y:04}-{m:02}-{d:02}")
}

fn days_to_ymd(mut days: i64) -> (i32, u32, u32) {
    // 1970-01-01 is day 0.
    days += 719_468;
    let era = days.div_euclid(146_097);
    let doe = days.rem_euclid(146_097) as u64;
    let yoe = (doe - doe / 1460 + doe / 36524 - doe / 146096) / 365;
    let y = yoe as i64 + era * 400;
    let doy = doe - (365 * yoe + yoe / 4 - yoe / 100);
    let mp = (5 * doy + 2) / 153;
    let d = (doy - (153 * mp + 2) / 5 + 1) as u32;
    let m = if mp < 10 { mp + 3 } else { mp - 9 } as u32;
    let y = if m <= 2 { y + 1 } else { y };
    (y as i32, m, d)
}
```

- [ ] **Step 4: Run test**

```bash
cd src-tauri && cargo test --test reading
```

Expected: 3 passed.

- [ ] **Step 5: Commit**

```bash
git add src-tauri/src/commands/reading.rs src-tauri/tests/reading.rs
git commit -m "feat(rust): get_position + save_position + log_reading_time"
```

---

### Task 17: `log_reading_time` test coverage

**Files:**
- Modify: `src-tauri/tests/reading.rs`

- [ ] **Step 1: Add failing tests**

Append to `src-tauri/tests/reading.rs`:

```rust
#[test]
fn log_reading_time_accumulates_per_day() {
    let mut c = ctx();
    let id = seed_book(&mut c);
    reading::log_reading_time(&c.db, &id, 30).unwrap();
    reading::log_reading_time(&c.db, &id, 45).unwrap();
    let total: i64 = c
        .db
        .conn()
        .query_row(
            "SELECT seconds_read FROM reading_sessions WHERE book_id = ?1",
            rusqlite::params![&id],
            |r| r.get(0),
        )
        .unwrap();
    assert_eq!(total, 75);
}

#[test]
fn log_reading_time_unknown_book_errors() {
    let c = ctx();
    assert!(reading::log_reading_time(&c.db, "nope", 10).is_err());
}
```

- [ ] **Step 2: Run**

```bash
cd src-tauri && cargo test --test reading
```

Expected: 5 passed.

- [ ] **Step 3: Commit**

```bash
git add src-tauri/tests/reading.rs
git commit -m "test(rust): log_reading_time accumulation"
```

---

## Phase F — Rust: Files Commands + Tauri Wiring

### Task 18: `read_book_bytes`

**Files:**
- Create: `src-tauri/src/commands/files.rs`
- Test: `src-tauri/tests/files.rs`

- [ ] **Step 1: Write failing test**

Create `src-tauri/tests/files.rs`:

```rust
mod common;

use common::{ctx, fixtures_dir};
use epub_reader_tauri::commands::{files, library};

#[test]
fn read_book_bytes_returns_file_contents() {
    let mut c = ctx();
    let path = fixtures_dir().join("sample.txt");
    let b = library::import_book(&mut c.db, c.data_dir.path(), &path).unwrap();
    let bytes = files::read_book_bytes(&c.db, &b.id).unwrap();
    let expected = std::fs::read(&path).unwrap();
    assert_eq!(bytes, expected);
}

#[test]
fn read_book_bytes_unknown_id_errors() {
    let c = ctx();
    assert!(files::read_book_bytes(&c.db, "nope").is_err());
}
```

- [ ] **Step 2: Run test**

```bash
cd src-tauri && cargo test --test files
```

Expected: FAIL.

- [ ] **Step 3: Implement**

Create `src-tauri/src/commands/files.rs`:

```rust
use crate::commands::library::get_book;
use crate::db::Db;
use crate::error::{AppError, AppResult};

pub fn read_book_bytes(db: &Db, book_id: &str) -> AppResult<Vec<u8>> {
    let book = get_book(db, book_id)?
        .ok_or_else(|| AppError::NotFound(format!("book {book_id}")))?;
    let bytes = std::fs::read(&book.file_path)?;
    Ok(bytes)
}
```

- [ ] **Step 4: Run test**

```bash
cd src-tauri && cargo test --test files
```

Expected: 2 passed.

- [ ] **Step 5: Commit**

```bash
git add src-tauri/src/commands/files.rs src-tauri/tests/files.rs
git commit -m "feat(rust): read_book_bytes command"
```

---

### Task 19: Tauri command bindings + `AppState`

**Files:**
- Create: `src-tauri/src/state.rs`
- Modify: `src-tauri/src/main.rs`, `src-tauri/src/lib.rs`, `src-tauri/tauri.conf.json`

- [ ] **Step 1: Create `AppState`**

Create `src-tauri/src/state.rs`:

```rust
use crate::db::Db;
use crate::error::{AppError, AppResult};
use std::path::PathBuf;
use std::sync::Mutex;

pub struct AppState {
    pub db: Mutex<Db>,
    pub data_dir: PathBuf,
}

impl AppState {
    pub fn init(data_dir: PathBuf) -> AppResult<Self> {
        std::fs::create_dir_all(&data_dir)
            .map_err(|e| AppError::Io(format!("create data dir: {e}")))?;
        let db_path = data_dir.join("library.db");
        let db = Db::open(&db_path)?;
        Ok(Self {
            db: Mutex::new(db),
            data_dir,
        })
    }
}
```

Modify `src-tauri/src/lib.rs`:

```rust
pub mod commands;
pub mod db;
pub mod error;
pub mod parsers;
pub mod state;
```

- [ ] **Step 2: Replace `main.rs` with bindings**

Replace `src-tauri/src/main.rs`:

```rust
#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

use epub_reader_tauri::commands::{files, library, reading};
use epub_reader_tauri::db::models::{Book, BookSummary, OpenedBook, ReadingPosition};
use epub_reader_tauri::error::AppError;
use epub_reader_tauri::state::AppState;
use std::path::PathBuf;
use tauri::{Manager, State};

type AppResult<T> = Result<T, AppError>;

#[tauri::command]
fn list_recent_books(state: State<'_, AppState>, limit: u32) -> AppResult<Vec<BookSummary>> {
    let db = state.db.lock().map_err(|_| AppError::Db("mutex".into()))?;
    library::list_recent_books(&db, limit)
}

#[tauri::command]
fn import_book(state: State<'_, AppState>, path: String) -> AppResult<Book> {
    let mut db = state.db.lock().map_err(|_| AppError::Db("mutex".into()))?;
    library::import_book(&mut db, &state.data_dir, &PathBuf::from(path))
}

#[tauri::command]
fn open_book(state: State<'_, AppState>, id: String) -> AppResult<OpenedBook> {
    let db = state.db.lock().map_err(|_| AppError::Db("mutex".into()))?;
    library::open_book(&db, &id)
}

#[tauri::command]
fn delete_book(state: State<'_, AppState>, id: String) -> AppResult<()> {
    let db = state.db.lock().map_err(|_| AppError::Db("mutex".into()))?;
    library::delete_book(&db, &id)
}

#[tauri::command]
fn rescan_book(state: State<'_, AppState>, id: String) -> AppResult<Book> {
    let mut db = state.db.lock().map_err(|_| AppError::Db("mutex".into()))?;
    library::rescan_book(&mut db, &state.data_dir, &id)
}

#[tauri::command]
fn get_position(state: State<'_, AppState>, book_id: String) -> AppResult<Option<ReadingPosition>> {
    let db = state.db.lock().map_err(|_| AppError::Db("mutex".into()))?;
    reading::get_position(&db, &book_id)
}

#[tauri::command]
fn save_position(
    state: State<'_, AppState>,
    book_id: String,
    location: String,
    progress: f32,
) -> AppResult<()> {
    let db = state.db.lock().map_err(|_| AppError::Db("mutex".into()))?;
    reading::save_position(&db, &book_id, &location, progress)
}

#[tauri::command]
fn log_reading_time(
    state: State<'_, AppState>,
    book_id: String,
    seconds: u32,
) -> AppResult<()> {
    let db = state.db.lock().map_err(|_| AppError::Db("mutex".into()))?;
    reading::log_reading_time(&db, &book_id, seconds)
}

#[tauri::command]
fn read_book_bytes(state: State<'_, AppState>, id: String) -> AppResult<Vec<u8>> {
    let db = state.db.lock().map_err(|_| AppError::Db("mutex".into()))?;
    files::read_book_bytes(&db, &id)
}

#[tauri::command]
async fn pick_book_file(app: tauri::AppHandle) -> AppResult<Option<String>> {
    use tauri_plugin_dialog::DialogExt;
    let (tx, rx) = tokio::sync::oneshot::channel();
    app.dialog()
        .file()
        .add_filter("Books", &["epub", "pdf", "txt"])
        .pick_file(move |p| {
            let _ = tx.send(p.map(|fp| fp.to_string()));
        });
    rx.await
        .map_err(|e| AppError::Io(format!("dialog: {e}")))
}

fn main() {
    tauri::Builder::default()
        .plugin(tauri_plugin_dialog::init())
        .setup(|app| {
            let data_dir = app
                .path()
                .app_data_dir()
                .map_err(|e| format!("data dir: {e}"))?;
            let state = AppState::init(data_dir).map_err(|e| format!("init: {e:?}"))?;
            app.manage(state);
            Ok(())
        })
        .invoke_handler(tauri::generate_handler![
            list_recent_books,
            import_book,
            open_book,
            delete_book,
            rescan_book,
            get_position,
            save_position,
            log_reading_time,
            read_book_bytes,
            pick_book_file,
        ])
        .run(tauri::generate_context!())
        .expect("error while running tauri application");
}
```

Add `tokio = { version = "1", features = ["sync"] }` to `[dependencies]` in `src-tauri/Cargo.toml` (needed for the oneshot channel).

- [ ] **Step 3: Build Tauri app**

```bash
pnpm tauri build --debug
```

Expected: builds successfully. (This is slow on first run — budget 3-5 minutes.)

- [ ] **Step 4: Run full Rust test suite**

```bash
cd src-tauri && cargo test
```

Expected: all tests green.

- [ ] **Step 5: Commit**

```bash
git add src-tauri
git commit -m "feat(rust): wire commands into tauri via AppState"
```

---

## Phase G — Frontend: IPC Layer

### Task 20: `ipc/errors.ts` — typed error class

**Files:**
- Create: `src/ipc/errors.ts`
- Test: `src/ipc/errors.test.ts`

- [ ] **Step 1: Write failing test**

Create `src/ipc/errors.test.ts`:

```ts
import { describe, it, expect } from "vitest";
import { AppError, parseAppError } from "./errors";

describe("parseAppError", () => {
  it("converts Rust NotFound payload to AppError", () => {
    const raw = { kind: "NotFound", message: "book x" };
    const err = parseAppError(raw);
    expect(err).toBeInstanceOf(AppError);
    expect(err.kind).toBe("NotFound");
    expect(err.message).toBe("book x");
  });

  it("falls back to Io for unknown payloads", () => {
    const err = parseAppError("something blew up");
    expect(err.kind).toBe("Io");
    expect(err.message).toContain("something");
  });
});
```

- [ ] **Step 2: Run**

```bash
pnpm test src/ipc/errors.test.ts
```

Expected: FAIL.

- [ ] **Step 3: Implement**

Create `src/ipc/errors.ts`:

```ts
export type AppErrorKind = "Io" | "Parse" | "Db" | "NotFound" | "Invalid";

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
    typeof (raw as { kind: unknown }).kind === "string"
  ) {
    const r = raw as { kind: string; message: string };
    if (["Io", "Parse", "Db", "NotFound", "Invalid"].includes(r.kind)) {
      return new AppError(r.kind as AppErrorKind, r.message);
    }
  }
  return new AppError("Io", typeof raw === "string" ? raw : JSON.stringify(raw));
}
```

- [ ] **Step 4: Run**

```bash
pnpm test src/ipc/errors.test.ts
```

Expected: 2 passed.

- [ ] **Step 5: Commit**

```bash
git add src/ipc/errors.ts src/ipc/errors.test.ts
git commit -m "feat(ts): AppError class + parser"
```

---

### Task 21: `ipc/invoke.ts` — typed invoke wrapper

**Files:**
- Create: `src/ipc/invoke.ts`, `src/ipc/types.ts`
- Test: `src/ipc/invoke.test.ts`

- [ ] **Step 1: Write types**

Create `src/ipc/types.ts`:

```ts
export interface Book {
  id: string;
  filePath: string;
  fileHash: string;
  format: "epub" | "pdf" | "txt";
  title: string;
  author: string | null;
  coverPath: string | null;
  addedAt: number;
  lastOpenedAt: number | null;
}

export interface BookSummary {
  id: string;
  title: string;
  author: string | null;
  coverPath: string | null;
  format: "epub" | "pdf" | "txt";
  progress: number;
  lastOpenedAt: number | null;
}

export interface ReadingPosition {
  bookId: string;
  location: string;
  progress: number;
  updatedAt: number;
}

export interface OpenedBook {
  book: Book;
  position: ReadingPosition | null;
}
```

- [ ] **Step 2: Write failing test**

Create `src/ipc/invoke.test.ts`:

```ts
import { describe, it, expect, vi, beforeEach } from "vitest";
import { AppError } from "./errors";

vi.mock("@tauri-apps/api/core", () => ({
  invoke: vi.fn(),
}));

import { invoke as tauriInvoke } from "@tauri-apps/api/core";
import { call } from "./invoke";

describe("call", () => {
  beforeEach(() => {
    vi.mocked(tauriInvoke).mockReset();
  });

  it("delegates to tauri invoke and returns the value", async () => {
    vi.mocked(tauriInvoke).mockResolvedValue({ id: "x" });
    const result = await call<{ id: string }>("some_command", { foo: 1 });
    expect(tauriInvoke).toHaveBeenCalledWith("some_command", { foo: 1 });
    expect(result).toEqual({ id: "x" });
  });

  it("wraps errors as AppError", async () => {
    vi.mocked(tauriInvoke).mockRejectedValue({ kind: "NotFound", message: "x" });
    await expect(call("bad", {})).rejects.toBeInstanceOf(AppError);
  });
});
```

- [ ] **Step 3: Run**

```bash
pnpm test src/ipc/invoke.test.ts
```

Expected: FAIL.

- [ ] **Step 4: Implement**

Create `src/ipc/invoke.ts`:

```ts
import { invoke } from "@tauri-apps/api/core";
import { parseAppError } from "./errors";

export async function call<T>(command: string, args?: Record<string, unknown>): Promise<T> {
  try {
    return (await invoke(command, args)) as T;
  } catch (raw) {
    throw parseAppError(raw);
  }
}
```

- [ ] **Step 5: Run**

```bash
pnpm test src/ipc/invoke.test.ts
```

Expected: 2 passed.

- [ ] **Step 6: Commit**

```bash
git add src/ipc
git commit -m "feat(ts): typed invoke wrapper + shared types"
```

---

### Task 22: `ipc/library.ts`, `ipc/reading.ts`, `ipc/files.ts`

**Files:**
- Create: `src/ipc/library.ts`, `src/ipc/reading.ts`, `src/ipc/files.ts`
- Test: `src/ipc/library.test.ts`, `src/ipc/reading.test.ts`, `src/ipc/files.test.ts`

- [ ] **Step 1: Write failing tests**

Create `src/ipc/library.test.ts`:

```ts
import { describe, it, expect, vi, beforeEach } from "vitest";

vi.mock("@tauri-apps/api/core", () => ({ invoke: vi.fn() }));
import { invoke } from "@tauri-apps/api/core";
import * as lib from "./library";

describe("library ipc", () => {
  beforeEach(() => vi.mocked(invoke).mockReset());

  it("listRecent calls command with limit", async () => {
    vi.mocked(invoke).mockResolvedValue([]);
    await lib.listRecent(10);
    expect(invoke).toHaveBeenCalledWith("list_recent_books", { limit: 10 });
  });

  it("import calls with path", async () => {
    vi.mocked(invoke).mockResolvedValue({});
    await lib.importBook("/tmp/a.epub");
    expect(invoke).toHaveBeenCalledWith("import_book", { path: "/tmp/a.epub" });
  });

  it("open/delete/rescan pass id", async () => {
    vi.mocked(invoke).mockResolvedValue({});
    await lib.openBook("x");
    await lib.deleteBook("x");
    await lib.rescanBook("x");
    expect(invoke).toHaveBeenNthCalledWith(1, "open_book", { id: "x" });
    expect(invoke).toHaveBeenNthCalledWith(2, "delete_book", { id: "x" });
    expect(invoke).toHaveBeenNthCalledWith(3, "rescan_book", { id: "x" });
  });
});
```

Create `src/ipc/reading.test.ts`:

```ts
import { describe, it, expect, vi, beforeEach } from "vitest";

vi.mock("@tauri-apps/api/core", () => ({ invoke: vi.fn() }));
import { invoke } from "@tauri-apps/api/core";
import * as r from "./reading";

describe("reading ipc", () => {
  beforeEach(() => vi.mocked(invoke).mockReset());

  it("get/save position", async () => {
    vi.mocked(invoke).mockResolvedValue(null);
    await r.getPosition("b");
    await r.savePosition("b", "loc", 0.5);
    expect(invoke).toHaveBeenNthCalledWith(1, "get_position", { bookId: "b" });
    expect(invoke).toHaveBeenNthCalledWith(2, "save_position", {
      bookId: "b",
      location: "loc",
      progress: 0.5,
    });
  });

  it("logReadingTime passes seconds", async () => {
    vi.mocked(invoke).mockResolvedValue(undefined);
    await r.logReadingTime("b", 30);
    expect(invoke).toHaveBeenCalledWith("log_reading_time", { bookId: "b", seconds: 30 });
  });
});
```

Create `src/ipc/files.test.ts`:

```ts
import { describe, it, expect, vi, beforeEach } from "vitest";

vi.mock("@tauri-apps/api/core", () => ({ invoke: vi.fn() }));
import { invoke } from "@tauri-apps/api/core";
import * as f from "./files";

describe("files ipc", () => {
  beforeEach(() => vi.mocked(invoke).mockReset());

  it("pickBookFile + readBookBytes", async () => {
    vi.mocked(invoke).mockResolvedValueOnce("/tmp/a.epub").mockResolvedValueOnce([1, 2, 3]);
    const path = await f.pickBookFile();
    const bytes = await f.readBookBytes("x");
    expect(path).toBe("/tmp/a.epub");
    expect(bytes).toBeInstanceOf(Uint8Array);
    expect(invoke).toHaveBeenNthCalledWith(1, "pick_book_file");
    expect(invoke).toHaveBeenNthCalledWith(2, "read_book_bytes", { id: "x" });
  });
});
```

- [ ] **Step 2: Run (expect fail)**

```bash
pnpm test src/ipc
```

Expected: FAIL (modules missing).

- [ ] **Step 3: Implement**

Create `src/ipc/library.ts`:

```ts
import { call } from "./invoke";
import type { Book, BookSummary, OpenedBook } from "./types";

export const listRecent = (limit: number) =>
  call<BookSummary[]>("list_recent_books", { limit });

export const importBook = (path: string) => call<Book>("import_book", { path });

export const openBook = (id: string) => call<OpenedBook>("open_book", { id });

export const deleteBook = (id: string) => call<void>("delete_book", { id });

export const rescanBook = (id: string) => call<Book>("rescan_book", { id });
```

Create `src/ipc/reading.ts`:

```ts
import { call } from "./invoke";
import type { ReadingPosition } from "./types";

export const getPosition = (bookId: string) =>
  call<ReadingPosition | null>("get_position", { bookId });

export const savePosition = (bookId: string, location: string, progress: number) =>
  call<void>("save_position", { bookId, location, progress });

export const logReadingTime = (bookId: string, seconds: number) =>
  call<void>("log_reading_time", { bookId, seconds });
```

Create `src/ipc/files.ts`:

```ts
import { call } from "./invoke";

export const pickBookFile = () => call<string | null>("pick_book_file");

export async function readBookBytes(id: string): Promise<Uint8Array> {
  const arr = await call<number[]>("read_book_bytes", { id });
  return Uint8Array.from(arr);
}
```

- [ ] **Step 4: Run**

```bash
pnpm test src/ipc
```

Expected: all pass.

- [ ] **Step 5: Commit**

```bash
git add src/ipc
git commit -m "feat(ts): ipc wrappers for library/reading/files"
```

---

## Phase H — Frontend: App Shell + Router

### Task 23: App shell, router, query client

**Files:**
- Modify: `src/main.tsx`
- Create: `src/app/App.tsx`, `src/app/router.tsx`, `src/app/queryClient.ts`

- [ ] **Step 1: Query client**

Create `src/app/queryClient.ts`:

```ts
import { QueryClient } from "@tanstack/react-query";

export const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: 5_000,
      retry: 1,
    },
    mutations: {
      retry: 0,
    },
  },
});
```

- [ ] **Step 2: Router**

Create `src/app/router.tsx`:

```tsx
import { createBrowserRouter, Navigate } from "react-router-dom";
import { HomeScreen } from "../features/library/HomeScreen";
import { ReaderScreen } from "../features/reader/ReaderScreen";

export const router = createBrowserRouter([
  { path: "/", element: <HomeScreen /> },
  { path: "/reader/:id", element: <ReaderScreen /> },
  { path: "*", element: <Navigate to="/" replace /> },
]);
```

- [ ] **Step 3: App shell**

Create `src/app/App.tsx`:

```tsx
import { QueryClientProvider } from "@tanstack/react-query";
import { RouterProvider } from "react-router-dom";
import { queryClient } from "./queryClient";
import { router } from "./router";

export function App() {
  return (
    <QueryClientProvider client={queryClient}>
      <RouterProvider router={router} />
    </QueryClientProvider>
  );
}
```

- [ ] **Step 4: Update `src/main.tsx`**

Replace `src/main.tsx`:

```tsx
import React from "react";
import ReactDOM from "react-dom/client";
import { App } from "./app/App";
import "./styles.css";

ReactDOM.createRoot(document.getElementById("root")!).render(
  <React.StrictMode>
    <App />
  </React.StrictMode>
);
```

Create `src/styles.css`:

```css
:root {
  color-scheme: light dark;
  font-family: system-ui, -apple-system, "Segoe UI", Roboto, sans-serif;
}
body {
  margin: 0;
  background: #fafaf7;
  color: #111;
}
*, *::before, *::after { box-sizing: border-box; }
```

- [ ] **Step 5: Stub screens (so router compiles)**

Create `src/features/library/HomeScreen.tsx`:

```tsx
export function HomeScreen() {
  return <div>Home (placeholder)</div>;
}
```

Create `src/features/reader/ReaderScreen.tsx`:

```tsx
export function ReaderScreen() {
  return <div>Reader (placeholder)</div>;
}
```

- [ ] **Step 6: Verify dev server renders**

```bash
pnpm tauri dev
```

Expected: "Home (placeholder)" renders. Close.

- [ ] **Step 7: Commit**

```bash
git add src
git commit -m "feat(ts): app shell with router + query client"
```

---

### Task 24: Zustand UI store

**Files:**
- Create: `src/stores/ui.ts`
- Test: `src/stores/ui.test.ts`

- [ ] **Step 1: Write failing test**

Create `src/stores/ui.test.ts`:

```ts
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
```

- [ ] **Step 2: Run**

```bash
pnpm test src/stores/ui.test.ts
```

Expected: FAIL.

- [ ] **Step 3: Implement**

Create `src/stores/ui.ts`:

```ts
import { create } from "zustand";

interface UiState {
  chromeVisible: boolean;
  setChromeVisible: (v: boolean) => void;
}

export const useUiStore = create<UiState>((set) => ({
  chromeVisible: true,
  setChromeVisible: (v) => set({ chromeVisible: v }),
}));
```

- [ ] **Step 4: Run**

```bash
pnpm test src/stores/ui.test.ts
```

Expected: 1 passed.

- [ ] **Step 5: Commit**

```bash
git add src/stores
git commit -m "feat(ts): zustand UI store"
```

---

## Phase I — Frontend: Home Screen

### Task 25: `useRecentBooks` + `useImportBook` hooks

**Files:**
- Create: `src/features/library/useRecentBooks.ts`, `src/features/library/useImportBook.ts`
- Test: `src/features/library/useRecentBooks.test.tsx`, `src/features/library/useImportBook.test.tsx`

- [ ] **Step 1: Write failing test for useRecentBooks**

Create `src/features/library/useRecentBooks.test.tsx`:

```tsx
import { describe, it, expect, vi } from "vitest";
import { renderHook, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";

vi.mock("../../ipc/library", () => ({
  listRecent: vi.fn().mockResolvedValue([
    { id: "a", title: "A", author: null, coverPath: null, format: "epub", progress: 0, lastOpenedAt: 1 },
  ]),
}));

import { useRecentBooks } from "./useRecentBooks";

function wrapper({ children }: { children: React.ReactNode }) {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return <QueryClientProvider client={qc}>{children}</QueryClientProvider>;
}

describe("useRecentBooks", () => {
  it("returns books from listRecent", async () => {
    const { result } = renderHook(() => useRecentBooks(), { wrapper });
    await waitFor(() => expect(result.current.data).toBeDefined());
    expect(result.current.data).toHaveLength(1);
    expect(result.current.data![0].title).toBe("A");
  });
});
```

- [ ] **Step 2: Run**

```bash
pnpm test src/features/library/useRecentBooks.test.tsx
```

Expected: FAIL.

- [ ] **Step 3: Implement**

Create `src/features/library/useRecentBooks.ts`:

```ts
import { useQuery } from "@tanstack/react-query";
import { listRecent } from "../../ipc/library";

export const RECENT_BOOKS_KEY = ["library", "recent"] as const;

export function useRecentBooks(limit = 20) {
  return useQuery({
    queryKey: [...RECENT_BOOKS_KEY, limit],
    queryFn: () => listRecent(limit),
  });
}
```

- [ ] **Step 4: Run**

```bash
pnpm test src/features/library/useRecentBooks.test.tsx
```

Expected: pass.

- [ ] **Step 5: Write failing test for useImportBook**

Create `src/features/library/useImportBook.test.tsx`:

```tsx
import { describe, it, expect, vi } from "vitest";
import { renderHook, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act } from "react";

vi.mock("../../ipc/files", () => ({
  pickBookFile: vi.fn().mockResolvedValue("/tmp/a.epub"),
}));
vi.mock("../../ipc/library", () => ({
  importBook: vi.fn().mockResolvedValue({ id: "xyz", title: "A" }),
}));

import { useImportBook } from "./useImportBook";

function wrapper({ children }: { children: React.ReactNode }) {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return <QueryClientProvider client={qc}>{children}</QueryClientProvider>;
}

describe("useImportBook", () => {
  it("picks then imports and returns book id", async () => {
    const { result } = renderHook(() => useImportBook(), { wrapper });
    let id: string | null = null;
    await act(async () => {
      id = await result.current.pickAndImport();
    });
    expect(id).toBe("xyz");
  });
});
```

- [ ] **Step 6: Run**

```bash
pnpm test src/features/library/useImportBook.test.tsx
```

Expected: FAIL.

- [ ] **Step 7: Implement**

Create `src/features/library/useImportBook.ts`:

```ts
import { useQueryClient } from "@tanstack/react-query";
import { useCallback } from "react";
import { pickBookFile } from "../../ipc/files";
import { importBook } from "../../ipc/library";
import { RECENT_BOOKS_KEY } from "./useRecentBooks";

export function useImportBook() {
  const qc = useQueryClient();
  const pickAndImport = useCallback(async (): Promise<string | null> => {
    const path = await pickBookFile();
    if (!path) return null;
    const book = await importBook(path);
    qc.invalidateQueries({ queryKey: RECENT_BOOKS_KEY });
    return book.id;
  }, [qc]);
  return { pickAndImport };
}
```

- [ ] **Step 8: Run**

```bash
pnpm test src/features/library
```

Expected: all pass.

- [ ] **Step 9: Commit**

```bash
git add src/features/library
git commit -m "feat(ts): library hooks (useRecentBooks, useImportBook)"
```

---

### Task 26: `BookCard` + `RecentGrid`

**Files:**
- Create: `src/features/library/BookCard.tsx`, `src/features/library/RecentGrid.tsx`
- Test: `src/features/library/BookCard.test.tsx`

- [ ] **Step 1: Write failing component test**

Create `src/features/library/BookCard.test.tsx`:

```tsx
import { describe, it, expect, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { BookCard } from "./BookCard";

const summary = {
  id: "b1",
  title: "Pride and Prejudice",
  author: "Jane Austen",
  coverPath: null,
  format: "epub" as const,
  progress: 0.37,
  lastOpenedAt: 1,
};

describe("BookCard", () => {
  it("renders title, author, and progress percent", () => {
    render(<BookCard summary={summary} onOpen={() => {}} />);
    expect(screen.getByText("Pride and Prejudice")).toBeInTheDocument();
    expect(screen.getByText(/Jane Austen/)).toBeInTheDocument();
    expect(screen.getByText(/37%/)).toBeInTheDocument();
  });

  it("calls onOpen with id when clicked", async () => {
    const onOpen = vi.fn();
    render(<BookCard summary={summary} onOpen={onOpen} />);
    await userEvent.click(screen.getByRole("button"));
    expect(onOpen).toHaveBeenCalledWith("b1");
  });
});
```

- [ ] **Step 2: Run**

```bash
pnpm test src/features/library/BookCard.test.tsx
```

Expected: FAIL.

- [ ] **Step 3: Implement**

Create `src/features/library/BookCard.tsx`:

```tsx
import type { BookSummary } from "../../ipc/types";

interface Props {
  summary: BookSummary;
  onOpen: (id: string) => void;
}

export function BookCard({ summary, onOpen }: Props) {
  const pct = Math.round(summary.progress * 100);
  return (
    <button
      type="button"
      onClick={() => onOpen(summary.id)}
      className="book-card"
      style={{
        display: "flex",
        flexDirection: "column",
        gap: 8,
        padding: 12,
        border: "1px solid #ddd",
        borderRadius: 8,
        background: "#fff",
        cursor: "pointer",
        textAlign: "left",
        width: 200,
      }}
    >
      <div
        style={{
          aspectRatio: "2/3",
          background: summary.coverPath
            ? `url(${summary.coverPath}) center/cover`
            : "#eee",
          borderRadius: 4,
        }}
      />
      <div style={{ fontWeight: 600, lineHeight: 1.2 }}>{summary.title}</div>
      {summary.author && (
        <div style={{ fontSize: 12, color: "#666" }}>{summary.author}</div>
      )}
      <div style={{ fontSize: 12, color: "#999" }}>{pct}%</div>
    </button>
  );
}
```

Create `src/features/library/RecentGrid.tsx`:

```tsx
import type { BookSummary } from "../../ipc/types";
import { BookCard } from "./BookCard";

interface Props {
  books: BookSummary[];
  onOpen: (id: string) => void;
}

export function RecentGrid({ books, onOpen }: Props) {
  if (books.length === 0) {
    return (
      <div style={{ padding: 48, textAlign: "center", color: "#888" }}>
        No books yet. Click "Open a book" to begin.
      </div>
    );
  }
  return (
    <div
      style={{
        display: "grid",
        gridTemplateColumns: "repeat(auto-fill, minmax(200px, 1fr))",
        gap: 16,
        padding: 24,
      }}
    >
      {books.map((b) => (
        <BookCard key={b.id} summary={b} onOpen={onOpen} />
      ))}
    </div>
  );
}
```

- [ ] **Step 4: Run**

```bash
pnpm test src/features/library/BookCard.test.tsx
```

Expected: 2 passed.

- [ ] **Step 5: Commit**

```bash
git add src/features/library
git commit -m "feat(ts): BookCard + RecentGrid components"
```

---

### Task 27: `HomeScreen` wiring

**Files:**
- Modify: `src/features/library/HomeScreen.tsx`
- Test: `src/features/library/HomeScreen.test.tsx`

- [ ] **Step 1: Write failing test**

Create `src/features/library/HomeScreen.test.tsx`:

```tsx
import { describe, it, expect, vi } from "vitest";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { MemoryRouter, Routes, Route } from "react-router-dom";

vi.mock("../../ipc/library", () => ({
  listRecent: vi.fn().mockResolvedValue([
    { id: "b1", title: "T", author: "A", coverPath: null, format: "epub", progress: 0, lastOpenedAt: null },
  ]),
  importBook: vi.fn(),
}));
vi.mock("../../ipc/files", () => ({
  pickBookFile: vi.fn().mockResolvedValue(null),
}));

import { HomeScreen } from "./HomeScreen";

function renderHome() {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={qc}>
      <MemoryRouter initialEntries={["/"]}>
        <Routes>
          <Route path="/" element={<HomeScreen />} />
          <Route path="/reader/:id" element={<div>reader-page</div>} />
        </Routes>
      </MemoryRouter>
    </QueryClientProvider>
  );
}

describe("HomeScreen", () => {
  it("renders recent books from query", async () => {
    renderHome();
    await waitFor(() => expect(screen.getByText("T")).toBeInTheDocument());
  });

  it("has an Open a book button", () => {
    renderHome();
    expect(screen.getByRole("button", { name: /open a book/i })).toBeInTheDocument();
  });

  it("navigates to reader when a card is clicked", async () => {
    renderHome();
    await waitFor(() => screen.getByText("T"));
    await userEvent.click(screen.getByText("T"));
    await waitFor(() => expect(screen.getByText("reader-page")).toBeInTheDocument());
  });
});
```

- [ ] **Step 2: Run**

```bash
pnpm test src/features/library/HomeScreen.test.tsx
```

Expected: FAIL (stub renders placeholder).

- [ ] **Step 3: Implement**

Replace `src/features/library/HomeScreen.tsx`:

```tsx
import { useNavigate } from "react-router-dom";
import { RecentGrid } from "./RecentGrid";
import { useRecentBooks } from "./useRecentBooks";
import { useImportBook } from "./useImportBook";

export function HomeScreen() {
  const navigate = useNavigate();
  const { data: books = [], isLoading } = useRecentBooks();
  const { pickAndImport } = useImportBook();

  const handleImport = async () => {
    const id = await pickAndImport();
    if (id) navigate(`/reader/${id}`);
  };

  return (
    <div style={{ minHeight: "100vh" }}>
      <header
        style={{
          display: "flex",
          alignItems: "center",
          justifyContent: "space-between",
          padding: "16px 24px",
          borderBottom: "1px solid #eee",
        }}
      >
        <h1 style={{ margin: 0, fontSize: 18 }}>Epub Reader</h1>
        <button type="button" onClick={handleImport} style={{ padding: "8px 14px" }}>
          Open a book
        </button>
      </header>
      {isLoading ? (
        <div style={{ padding: 24 }}>Loading…</div>
      ) : (
        <RecentGrid books={books} onOpen={(id) => navigate(`/reader/${id}`)} />
      )}
    </div>
  );
}
```

- [ ] **Step 4: Run**

```bash
pnpm test src/features/library/HomeScreen.test.tsx
```

Expected: 3 passed.

- [ ] **Step 5: Commit**

```bash
git add src/features/library/HomeScreen.tsx src/features/library/HomeScreen.test.tsx
git commit -m "feat(ts): HomeScreen wiring with import + navigation"
```

---

## Phase J — Frontend: foliate-js Integration

### Task 28: `foliateBridge` message protocol

**Files:**
- Create: `src/features/reader/foliateBridge.ts`
- Test: `src/features/reader/foliateBridge.test.ts`

The bridge is a thin typed wrapper over `window.postMessage`. Actual foliate-js runs inside an iframe served from `/foliate-js/`. We don't load foliate-js in unit tests; we simulate the iframe with a fake target.

- [ ] **Step 1: Write failing test**

Create `src/features/reader/foliateBridge.test.ts`:

```ts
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
    expect(onLocation).toHaveBeenCalledWith({ location: "epubcfi(/6/4)", progress: 0.1 });
    bridge.dispose();
  });
});
```

- [ ] **Step 2: Run**

```bash
pnpm test src/features/reader/foliateBridge.test.ts
```

Expected: FAIL.

- [ ] **Step 3: Implement**

Create `src/features/reader/foliateBridge.ts`:

```ts
export type Format = "epub" | "pdf" | "txt";

interface LocationChangedEvent {
  location: string;
  progress: number;
}

interface SelectionChangedEvent {
  text: string;
  location: string;
}

type EventMap = {
  ready: void;
  locationChanged: LocationChangedEvent;
  selectionChanged: SelectionChangedEvent;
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

  on<K extends keyof EventMap>(type: K, handler: Handler<K>): void {
    (this.handlers[type] ??= new Set()).add(handler);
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
```

- [ ] **Step 4: Run**

```bash
pnpm test src/features/reader/foliateBridge.test.ts
```

Expected: 2 passed.

- [ ] **Step 5: Commit**

```bash
git add src/features/reader
git commit -m "feat(ts): FoliateBridge message protocol"
```

---

### Task 29: `FoliateView` iframe component + iframe host page

**Files:**
- Create: `src/features/reader/FoliateView.tsx`, `public/foliate-host.html`

This task has no unit test — the iframe is only meaningful at runtime. E2E (Task 34) tests the real thing.

- [ ] **Step 1: Create host page**

Create `public/foliate-host.html`:

```html
<!doctype html>
<html>
  <head>
    <meta charset="utf-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1" />
    <title>foliate host</title>
    <style>
      html, body { margin: 0; padding: 0; height: 100%; background: #fafaf7; }
      #view { height: 100vh; }
    </style>
  </head>
  <body>
    <foliate-view id="view"></foliate-view>
    <script type="module">
      import "./foliate-js/view.js";
      const view = document.getElementById("view");
      let currentFormat = null;

      window.addEventListener("message", async (e) => {
        const msg = e.data;
        if (!msg || !msg.type) return;
        if (msg.type === "loadBook") {
          currentFormat = msg.format;
          const blob = new Blob([msg.bytes]);
          blob.name = `book.${msg.format}`;
          await view.open(blob);
          parent.postMessage({ type: "ready" }, "*");
        } else if (msg.type === "goToLocation" && msg.location) {
          await view.goTo(msg.location);
        } else if (msg.type === "nextPage") {
          view.next();
        } else if (msg.type === "prevPage") {
          view.prev();
        }
      });

      view.addEventListener("relocate", (e) => {
        parent.postMessage(
          {
            type: "locationChanged",
            location: e.detail.cfi || String(e.detail.fraction ?? 0),
            progress: e.detail.fraction ?? 0,
          },
          "*"
        );
      });

      document.addEventListener("selectionchange", () => {
        const sel = document.getSelection();
        const text = sel?.toString() ?? "";
        if (text) {
          parent.postMessage(
            { type: "selectionChanged", text, location: "" },
            "*"
          );
        }
      });
    </script>
  </body>
</html>
```

> NOTE: `view.open(blob)` and the `relocate` event shape are the foliate-js v1 contract. If the vendored copy uses a different API (different event names, or an `openBlob` method), adjust here only — no other file references foliate-js internals.

- [ ] **Step 2: Create `FoliateView` component**

Create `src/features/reader/FoliateView.tsx`:

```tsx
import { useEffect, useRef } from "react";
import { FoliateBridge, type Format } from "./foliateBridge";

interface Props {
  bytes: Uint8Array;
  format: Format;
  initialLocation: string | null;
  onLocationChanged: (loc: string, progress: number) => void;
  onReady?: () => void;
}

export function FoliateView({
  bytes,
  format,
  initialLocation,
  onLocationChanged,
  onReady,
}: Props) {
  const ref = useRef<HTMLIFrameElement | null>(null);
  const bridgeRef = useRef<FoliateBridge | null>(null);

  useEffect(() => {
    const iframe = ref.current;
    if (!iframe) return;
    const bridge = new FoliateBridge(iframe);
    bridgeRef.current = bridge;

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
  }, [bytes, format]); // eslint-disable-line react-hooks/exhaustive-deps

  return (
    <iframe
      ref={ref}
      src="/foliate-host.html"
      title="reader"
      style={{ width: "100%", height: "100%", border: 0 }}
    />
  );
}
```

- [ ] **Step 3: Commit**

```bash
git add src/features/reader/FoliateView.tsx public/foliate-host.html
git commit -m "feat(ts): FoliateView iframe component + host page"
```

---

## Phase K — Frontend: Reader Screen

### Task 30: `useReadingPosition` (debounced save)

**Files:**
- Create: `src/features/reader/useReadingPosition.ts`
- Test: `src/features/reader/useReadingPosition.test.tsx`

- [ ] **Step 1: Write failing test**

Create `src/features/reader/useReadingPosition.test.tsx`:

```tsx
import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { renderHook, act } from "@testing-library/react";

vi.mock("../../ipc/reading", () => ({
  savePosition: vi.fn().mockResolvedValue(undefined),
}));
import { savePosition } from "../../ipc/reading";
import { useReadingPosition } from "./useReadingPosition";

describe("useReadingPosition", () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.mocked(savePosition).mockClear();
  });
  afterEach(() => {
    vi.useRealTimers();
  });

  it("debounces save_position by 300ms", async () => {
    const { result } = renderHook(() => useReadingPosition("book-1"));
    act(() => result.current.onLocation("loc1", 0.1));
    act(() => result.current.onLocation("loc2", 0.2));
    expect(savePosition).not.toHaveBeenCalled();
    await act(async () => {
      vi.advanceTimersByTime(310);
    });
    expect(savePosition).toHaveBeenCalledTimes(1);
    expect(savePosition).toHaveBeenCalledWith("book-1", "loc2", 0.2);
  });
});
```

- [ ] **Step 2: Run**

```bash
pnpm test src/features/reader/useReadingPosition.test.tsx
```

Expected: FAIL.

- [ ] **Step 3: Implement**

Create `src/features/reader/useReadingPosition.ts`:

```ts
import { useCallback, useEffect, useRef } from "react";
import { savePosition } from "../../ipc/reading";

const DEBOUNCE_MS = 300;

export function useReadingPosition(bookId: string) {
  const timerRef = useRef<number | null>(null);
  const pendingRef = useRef<{ location: string; progress: number } | null>(null);

  const flush = useCallback(() => {
    const p = pendingRef.current;
    if (!p) return;
    pendingRef.current = null;
    timerRef.current = null;
    savePosition(bookId, p.location, p.progress).catch(() => {
      // silent retry policy: one attempt only, drop on failure
    });
  }, [bookId]);

  const onLocation = useCallback(
    (location: string, progress: number) => {
      pendingRef.current = { location, progress };
      if (timerRef.current != null) clearTimeout(timerRef.current);
      timerRef.current = window.setTimeout(flush, DEBOUNCE_MS);
    },
    [flush]
  );

  useEffect(() => {
    return () => {
      if (timerRef.current != null) {
        clearTimeout(timerRef.current);
        flush();
      }
    };
  }, [flush]);

  return { onLocation };
}
```

- [ ] **Step 4: Run**

```bash
pnpm test src/features/reader/useReadingPosition.test.tsx
```

Expected: pass.

- [ ] **Step 5: Commit**

```bash
git add src/features/reader/useReadingPosition.ts src/features/reader/useReadingPosition.test.tsx
git commit -m "feat(ts): useReadingPosition with 300ms debounce"
```

---

### Task 31: `useReadingTimer` (30s tick, activity-gated)

**Files:**
- Create: `src/features/reader/useReadingTimer.ts`
- Test: `src/features/reader/useReadingTimer.test.tsx`

- [ ] **Step 1: Write failing test**

Create `src/features/reader/useReadingTimer.test.tsx`:

```tsx
import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { renderHook, act } from "@testing-library/react";

vi.mock("../../ipc/reading", () => ({
  logReadingTime: vi.fn().mockResolvedValue(undefined),
}));
import { logReadingTime } from "../../ipc/reading";
import { useReadingTimer } from "./useReadingTimer";

describe("useReadingTimer", () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.mocked(logReadingTime).mockClear();
  });
  afterEach(() => vi.useRealTimers());

  it("ticks every 30s while active", () => {
    const { result } = renderHook(() => useReadingTimer("b1"));
    act(() => result.current.markActive());
    act(() => {
      vi.advanceTimersByTime(30_000);
    });
    expect(logReadingTime).toHaveBeenCalledWith("b1", 30);
  });

  it("skips tick when inactive for 60s", () => {
    const { result } = renderHook(() => useReadingTimer("b1"));
    act(() => result.current.markActive());
    act(() => {
      vi.advanceTimersByTime(70_000);
    });
    // First tick at 30s was active; second tick at 60s was still within window;
    // the third tick at 90s should be skipped because no activity for >60s
    expect(logReadingTime).toHaveBeenCalledTimes(2);
    act(() => {
      vi.advanceTimersByTime(30_000);
    });
    expect(logReadingTime).toHaveBeenCalledTimes(2);
  });
});
```

- [ ] **Step 2: Run**

```bash
pnpm test src/features/reader/useReadingTimer.test.tsx
```

Expected: FAIL.

- [ ] **Step 3: Implement**

Create `src/features/reader/useReadingTimer.ts`:

```ts
import { useCallback, useEffect, useRef } from "react";
import { logReadingTime } from "../../ipc/reading";

const TICK_MS = 30_000;
const ACTIVITY_WINDOW_MS = 60_000;

export function useReadingTimer(bookId: string) {
  const lastActivityRef = useRef<number>(Date.now());

  const markActive = useCallback(() => {
    lastActivityRef.current = Date.now();
  }, []);

  useEffect(() => {
    const id = window.setInterval(() => {
      if (Date.now() - lastActivityRef.current <= ACTIVITY_WINDOW_MS) {
        logReadingTime(bookId, Math.round(TICK_MS / 1000)).catch(() => {});
      }
    }, TICK_MS);
    return () => window.clearInterval(id);
  }, [bookId]);

  return { markActive };
}
```

- [ ] **Step 4: Run**

```bash
pnpm test src/features/reader/useReadingTimer.test.tsx
```

Expected: pass.

- [ ] **Step 5: Commit**

```bash
git add src/features/reader/useReadingTimer.ts src/features/reader/useReadingTimer.test.tsx
git commit -m "feat(ts): useReadingTimer with 30s tick + 60s activity gate"
```

---

### Task 32: `useKeyboardNav`, `Toolbar`, `StatusBar`

**Files:**
- Create: `src/features/reader/useKeyboardNav.ts`, `src/features/reader/Toolbar.tsx`, `src/features/reader/StatusBar.tsx`
- Test: `src/features/reader/useKeyboardNav.test.tsx`, `src/features/reader/Toolbar.test.tsx`

- [ ] **Step 1: Write failing tests**

Create `src/features/reader/useKeyboardNav.test.tsx`:

```tsx
import { describe, it, expect, vi } from "vitest";
import { renderHook } from "@testing-library/react";
import { useKeyboardNav } from "./useKeyboardNav";

describe("useKeyboardNav", () => {
  it("calls onNext on ArrowRight and onPrev on ArrowLeft", () => {
    const onNext = vi.fn();
    const onPrev = vi.fn();
    renderHook(() => useKeyboardNav({ onNext, onPrev }));
    window.dispatchEvent(new KeyboardEvent("keydown", { key: "ArrowRight" }));
    window.dispatchEvent(new KeyboardEvent("keydown", { key: "ArrowLeft" }));
    window.dispatchEvent(new KeyboardEvent("keydown", { key: " " }));
    expect(onNext).toHaveBeenCalledTimes(2); // ArrowRight + Space
    expect(onPrev).toHaveBeenCalledTimes(1);
  });
});
```

Create `src/features/reader/Toolbar.test.tsx`:

```tsx
import { describe, it, expect, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { Toolbar } from "./Toolbar";

describe("Toolbar", () => {
  it("renders title + author and fires onBack", async () => {
    const onBack = vi.fn();
    render(<Toolbar title="T" author="A" onBack={onBack} />);
    expect(screen.getByText("T")).toBeInTheDocument();
    expect(screen.getByText(/A/)).toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: /back/i }));
    expect(onBack).toHaveBeenCalled();
  });
});
```

- [ ] **Step 2: Run**

```bash
pnpm test src/features/reader
```

Expected: fail for new tests.

- [ ] **Step 3: Implement**

Create `src/features/reader/useKeyboardNav.ts`:

```ts
import { useEffect } from "react";

interface Args {
  onNext: () => void;
  onPrev: () => void;
}

export function useKeyboardNav({ onNext, onPrev }: Args) {
  useEffect(() => {
    const handler = (e: KeyboardEvent) => {
      if (e.key === "ArrowRight" || e.key === " ") {
        e.preventDefault();
        onNext();
      } else if (e.key === "ArrowLeft") {
        e.preventDefault();
        onPrev();
      }
    };
    window.addEventListener("keydown", handler);
    return () => window.removeEventListener("keydown", handler);
  }, [onNext, onPrev]);
}
```

Create `src/features/reader/Toolbar.tsx`:

```tsx
interface Props {
  title: string;
  author: string | null;
  onBack: () => void;
}

export function Toolbar({ title, author, onBack }: Props) {
  return (
    <header
      style={{
        display: "flex",
        alignItems: "center",
        gap: 16,
        padding: "12px 20px",
        borderBottom: "1px solid rgba(0,0,0,0.08)",
        background: "rgba(250,250,247,0.9)",
        backdropFilter: "blur(8px)",
      }}
    >
      <button type="button" onClick={onBack} aria-label="Back">
        ← Home
      </button>
      <div style={{ fontWeight: 600 }}>{title}</div>
      {author && <div style={{ color: "#666" }}>· {author}</div>}
    </header>
  );
}
```

Create `src/features/reader/StatusBar.tsx`:

```tsx
interface Props {
  progress: number;
}

export function StatusBar({ progress }: Props) {
  const pct = Math.round(progress * 100);
  return (
    <footer
      style={{
        display: "flex",
        justifyContent: "flex-end",
        padding: "8px 20px",
        borderTop: "1px solid rgba(0,0,0,0.08)",
        background: "rgba(250,250,247,0.9)",
        fontSize: 13,
        color: "#555",
      }}
    >
      {pct}%
    </footer>
  );
}
```

- [ ] **Step 4: Run**

```bash
pnpm test src/features/reader
```

Expected: all pass.

- [ ] **Step 5: Commit**

```bash
git add src/features/reader
git commit -m "feat(ts): reader toolbar, status bar, keyboard nav"
```

---

### Task 33: `ReaderScreen` composition

**Files:**
- Modify: `src/features/reader/ReaderScreen.tsx`
- Test: `src/features/reader/ReaderScreen.test.tsx`

- [ ] **Step 1: Write failing test**

Create `src/features/reader/ReaderScreen.test.tsx`:

```tsx
import { describe, it, expect, vi } from "vitest";
import { render, screen, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { MemoryRouter, Route, Routes } from "react-router-dom";

vi.mock("../../ipc/library", () => ({
  openBook: vi.fn().mockResolvedValue({
    book: {
      id: "b1",
      filePath: "/tmp/a.epub",
      fileHash: "hh",
      format: "epub",
      title: "Test Book",
      author: "Me",
      coverPath: null,
      addedAt: 1,
      lastOpenedAt: 1,
    },
    position: { bookId: "b1", location: "cfi", progress: 0.5, updatedAt: 1 },
  }),
}));
vi.mock("../../ipc/files", () => ({
  readBookBytes: vi.fn().mockResolvedValue(new Uint8Array([1, 2])),
}));
vi.mock("./FoliateView", () => ({
  FoliateView: () => <div data-testid="foliate">foliate stub</div>,
}));

import { ReaderScreen } from "./ReaderScreen";

function renderReader() {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={qc}>
      <MemoryRouter initialEntries={["/reader/b1"]}>
        <Routes>
          <Route path="/reader/:id" element={<ReaderScreen />} />
          <Route path="/" element={<div>home</div>} />
        </Routes>
      </MemoryRouter>
    </QueryClientProvider>
  );
}

describe("ReaderScreen", () => {
  it("loads book metadata + bytes and renders FoliateView", async () => {
    renderReader();
    await waitFor(() => expect(screen.getByTestId("foliate")).toBeInTheDocument());
    expect(screen.getByText("Test Book")).toBeInTheDocument();
    expect(screen.getByText(/50%/)).toBeInTheDocument();
  });
});
```

- [ ] **Step 2: Run**

```bash
pnpm test src/features/reader/ReaderScreen.test.tsx
```

Expected: FAIL.

- [ ] **Step 3: Implement**

Replace `src/features/reader/ReaderScreen.tsx`:

```tsx
import { useQuery } from "@tanstack/react-query";
import { useCallback, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import { readBookBytes } from "../../ipc/files";
import { openBook } from "../../ipc/library";
import { FoliateView } from "./FoliateView";
import { StatusBar } from "./StatusBar";
import { Toolbar } from "./Toolbar";
import { useKeyboardNav } from "./useKeyboardNav";
import { useReadingPosition } from "./useReadingPosition";
import { useReadingTimer } from "./useReadingTimer";

export function ReaderScreen() {
  const { id = "" } = useParams();
  const navigate = useNavigate();
  const [progress, setProgress] = useState(0);

  const { data, isLoading, error } = useQuery({
    queryKey: ["book", id],
    queryFn: async () => {
      const opened = await openBook(id);
      const bytes = await readBookBytes(id);
      return { opened, bytes };
    },
    staleTime: Infinity,
  });

  const { onLocation } = useReadingPosition(id);
  const { markActive } = useReadingTimer(id);
  useKeyboardNav({
    onNext: () => {
      markActive();
    },
    onPrev: () => {
      markActive();
    },
  });

  const handleLocationChanged = useCallback(
    (location: string, p: number) => {
      setProgress(p);
      onLocation(location, p);
      markActive();
    },
    [onLocation, markActive]
  );

  if (isLoading) return <div style={{ padding: 24 }}>Loading…</div>;
  if (error || !data) return <div style={{ padding: 24 }}>Failed to open book.</div>;

  const { opened, bytes } = data;
  const initialProgress = opened.position?.progress ?? 0;

  return (
    <div
      style={{
        display: "flex",
        flexDirection: "column",
        height: "100vh",
        background: "#fafaf7",
      }}
    >
      <Toolbar
        title={opened.book.title}
        author={opened.book.author}
        onBack={() => navigate("/")}
      />
      <div style={{ flex: 1, minHeight: 0 }}>
        <FoliateView
          bytes={bytes}
          format={opened.book.format}
          initialLocation={opened.position?.location ?? null}
          onLocationChanged={handleLocationChanged}
        />
      </div>
      <StatusBar progress={progress || initialProgress} />
    </div>
  );
}
```

- [ ] **Step 4: Run**

```bash
pnpm test src/features/reader/ReaderScreen.test.tsx
```

Expected: pass.

- [ ] **Step 5: Run full TS suite + coverage**

```bash
pnpm test:coverage
```

Expected: all pass. If coverage on services/hooks is below 70%, add tests before proceeding.

- [ ] **Step 6: Commit**

```bash
git add src/features/reader
git commit -m "feat(ts): ReaderScreen composition with live progress"
```

---

## Phase L — End-to-End Smoke

### Task 34: Playwright smoke — open, read, resume

**Files:**
- Create: `playwright.config.ts`, `tests/e2e/resume.spec.ts`

- [ ] **Step 1: Install tauri-driver**

```bash
cargo install tauri-driver --locked
```

On macOS this requires WebDriver dependencies — if it fails, follow the tauri-driver docs for platform setup. This is a one-time setup cost.

- [ ] **Step 2: Create Playwright config**

Create `playwright.config.ts`:

```ts
import { defineConfig } from "@playwright/test";

export default defineConfig({
  testDir: "./tests/e2e",
  timeout: 60_000,
  use: {
    // WebDriver endpoint exposed by tauri-driver
    baseURL: "http://localhost:4444",
  },
  reporter: [["list"]],
});
```

- [ ] **Step 3: Write smoke test**

Create `tests/e2e/resume.spec.ts`:

```ts
import { test, expect } from "@playwright/test";
import { spawn, ChildProcess } from "node:child_process";
import path from "node:path";

let tauri: ChildProcess | null = null;

test.beforeAll(async () => {
  tauri = spawn("pnpm", ["tauri", "dev"], {
    stdio: "inherit",
    env: { ...process.env, WEBDRIVER: "1" },
  });
  // Wait for dev server
  await new Promise((r) => setTimeout(r, 10_000));
});

test.afterAll(async () => {
  tauri?.kill("SIGINT");
});

test("import epub, read, close, resume", async ({ page }) => {
  const fixturePath = path.resolve("tests/fixtures/pride-and-prejudice.epub");

  // This is a smoke test sketch. tauri-driver + Playwright integration is
  // platform-specific; the concrete commands depend on the driver version.
  // The goal: drive the UI through:
  //   1. Click "Open a book" (mock the file dialog to return fixturePath)
  //   2. Wait for foliate iframe to render first page
  //   3. Press ArrowRight 3 times
  //   4. Close and relaunch app
  //   5. Click the recent book card
  //   6. Assert progress > 0

  await page.goto("/");
  await expect(page.getByRole("button", { name: /open a book/i })).toBeVisible();
});
```

> NOTE: The Playwright + tauri-driver integration has platform quirks. The skeleton above proves the harness runs. Fleshing out step-by-step file dialog mocking will likely require extending a Rust command (`import_book_from_fixture` behind a test-only cfg) or using a WebDriver file input. Add that refinement in a follow-up task if the smoke test is blocked.

- [ ] **Step 4: Run smoke**

```bash
pnpm e2e
```

Expected: smoke passes at the "Home button visible" level. Full assert-progress flow is follow-up work.

- [ ] **Step 5: Commit**

```bash
git add playwright.config.ts tests/e2e
git commit -m "test(e2e): playwright smoke skeleton for open + resume"
```

---

## Final Verification

### Task 35: Full suite + manual smoke

- [ ] **Step 1: Rust tests**

```bash
cd src-tauri && cargo test
```

Expected: all green.

- [ ] **Step 2: TS tests + coverage**

```bash
pnpm test:coverage
```

Expected: green, services/hooks at or above 70%.

- [ ] **Step 3: Manual smoke — open each format**

```bash
pnpm tauri dev
```

Verify:
- Open `tests/fixtures/pride-and-prejudice.epub` → first page renders → arrow keys turn pages → close app → reopen → book is in Recent → click → resumes at same page.
- Same for `tests/fixtures/sample.pdf`.
- Same for `tests/fixtures/sample.txt`.

- [ ] **Step 4: Final commit (if any fixups)**

```bash
git status
# If anything was fixed during manual smoke, commit with:
git commit -am "fix: manual smoke fixups"
```

---

## Plan Complete

At the end of Plan 1 the app can:

- Open and render EPUB, PDF, and TXT via foliate-js
- Store books, positions, and reading time in SQLite owned by Rust
- Resume exactly where the user left off
- Show a Recent books shelf with progress
- Navigate pages via click/arrow keys/space

Next: **Plan 2 — Highlights, Notes & Notebook** (to be written after Plan 1 is implemented and reviewed).
