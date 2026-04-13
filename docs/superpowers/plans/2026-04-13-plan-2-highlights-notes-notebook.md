# Plan 2 — Highlights, Notes & Notebook

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Add the annotation layer to the reader. Users can select text, highlight it in one of 5 colors, attach a rich-text note (Tiptap) to any highlight, see all notes for a book in a Notebook panel, and export/import the notebook as markdown.

**Architecture:** Highlights and notes are Rust-owned durable state (already has tables from Plan 1's migration 0001). New Tauri commands wrap pure Rust command functions. The frontend gets a Tiptap-based NoteEditor, a SelectionPopover that listens to foliate-js selection events, and a NotebookPanel overlay on the ReaderScreen. Tiptap handles markdown↔JSON conversion on the frontend via `tiptap-markdown`; Rust just stores both strings verbatim.

**Tech Stack additions:** `@tiptap/react`, `@tiptap/starter-kit`, `tiptap-markdown`. No new Rust crates — highlights/notes tables already exist from Plan 1 migration.

**Spec:** `docs/superpowers/specs/2026-04-13-tauri-epub-reader-v1-design.md` §8.3 notebook, §F highlights.

**Predecessor:** Plan 1 complete. 32 TS + 31 Rust tests green. ReaderScreen renders foliate-js, resume works, typed IPC layer exists.

---

## File Structure

**Rust (`src-tauri/`)**

- `src/commands/highlights.rs` — `list_highlights`, `create_highlight`, `update_highlight`, `delete_highlight`
- `src/commands/notes.rs` — `list_notes`, `get_note`, `upsert_note`, `delete_note`, `export_notes_markdown`, `import_notes_markdown`
- `src/db/models.rs` — extend with `Highlight`, `NewHighlight`, `HighlightPatch`, `Note`, `NoteInput`
- `src/commands/mod.rs` — re-export new modules
- `src/lib.rs` — register 10 new `#[tauri::command]` handlers
- `tests/highlights.rs` — integration tests
- `tests/notes.rs` — integration tests

**Frontend (`src/`)**

- `ipc/types.ts` — extend with `Highlight`, `NewHighlight`, `HighlightPatch`, `Note`, `NoteInput`, `HighlightColor`
- `ipc/highlights.ts` — wrappers
- `ipc/notes.ts` — wrappers
- `features/notebook/useHighlights.ts` — TanStack Query hook
- `features/notebook/useNotes.ts` — TanStack Query hook
- `features/notebook/NoteEditor.tsx` — Tiptap instance, debounced upsert
- `features/notebook/NotebookPanel.tsx` — list + editor, export/import buttons
- `features/notebook/NoteCard.tsx` — list item
- `features/reader/SelectionPopover.tsx` — color picker + "Add note"
- `features/reader/ReaderScreen.tsx` — modify to wire selection + notebook panel
- `features/reader/foliateBridge.ts` — may need minor extension if selection payload needs more fields

---

## Phase M — Rust Highlights CRUD

### Task M1: Highlight models + list/create

**Files:**
- Modify: `src-tauri/src/db/models.rs`
- Create: `src-tauri/src/commands/highlights.rs`
- Modify: `src-tauri/src/commands/mod.rs`
- Test: `src-tauri/tests/highlights.rs`

- [ ] **Step 1: Extend models**

Append to `src-tauri/src/db/models.rs`:

```rust
#[derive(Debug, Clone, Serialize, Deserialize, PartialEq)]
#[serde(rename_all = "camelCase")]
pub struct Highlight {
    pub id: String,
    pub book_id: String,
    pub location: String,
    pub text: String,
    pub color: String,
    pub note_id: Option<String>,
    pub created_at: i64,
    pub updated_at: i64,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct NewHighlight {
    pub book_id: String,
    pub location: String,
    pub text: String,
    pub color: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct HighlightPatch {
    pub color: Option<String>,
    pub note_id: Option<Option<String>>, // double-option: outer=present, inner=set-to-null
}
```

> NOTE on `note_id`: use `Option<Option<String>>` so a patch can distinguish "don't touch note_id" from "set note_id to null". Serde's `default` attribute + `skip_serializing_if` will handle it idiomatically.

Fix the `HighlightPatch.note_id` declaration:

```rust
#[derive(Debug, Clone, Serialize, Deserialize, Default)]
#[serde(rename_all = "camelCase")]
pub struct HighlightPatch {
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub color: Option<String>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub note_id: Option<NoteIdUpdate>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase", tag = "op", content = "value")]
pub enum NoteIdUpdate {
    Set(String),
    Clear,
}
```

- [ ] **Step 2: Write failing test**

Create `src-tauri/tests/highlights.rs`:

```rust
mod common;

use common::{ctx, fixtures_dir};
use epub_reader_tauri::commands::{highlights, library};
use epub_reader_tauri::db::models::{NewHighlight, HighlightPatch, NoteIdUpdate};

fn seed_book(c: &mut common::TestCtx) -> String {
    let path = fixtures_dir().join("sample.txt");
    library::import_book(&mut c.db, c.data_dir.path(), &path)
        .unwrap()
        .id
}

#[test]
fn create_and_list_highlights() {
    let mut c = ctx();
    let book_id = seed_book(&mut c);
    let h = highlights::create_highlight(
        &c.db,
        NewHighlight {
            book_id: book_id.clone(),
            location: "loc1".into(),
            text: "hello".into(),
            color: "yellow".into(),
        },
    )
    .unwrap();
    assert_eq!(h.book_id, book_id);
    assert_eq!(h.text, "hello");
    assert_eq!(h.color, "yellow");
    assert!(h.note_id.is_none());

    let list = highlights::list_highlights(&c.db, &book_id).unwrap();
    assert_eq!(list.len(), 1);
    assert_eq!(list[0].id, h.id);
}

#[test]
fn create_rejects_empty_text_and_location() {
    let mut c = ctx();
    let book_id = seed_book(&mut c);
    let bad_text = highlights::create_highlight(
        &c.db,
        NewHighlight {
            book_id: book_id.clone(),
            location: "loc".into(),
            text: "".into(),
            color: "yellow".into(),
        },
    );
    assert!(bad_text.is_err());
    let bad_loc = highlights::create_highlight(
        &c.db,
        NewHighlight {
            book_id: book_id.clone(),
            location: "".into(),
            text: "text".into(),
            color: "yellow".into(),
        },
    );
    assert!(bad_loc.is_err());
}

#[test]
fn create_rejects_invalid_color() {
    let mut c = ctx();
    let book_id = seed_book(&mut c);
    let res = highlights::create_highlight(
        &c.db,
        NewHighlight {
            book_id,
            location: "loc".into(),
            text: "text".into(),
            color: "purple".into(),
        },
    );
    assert!(res.is_err());
}

#[test]
fn update_changes_color() {
    let mut c = ctx();
    let book_id = seed_book(&mut c);
    let h = highlights::create_highlight(
        &c.db,
        NewHighlight {
            book_id,
            location: "loc".into(),
            text: "text".into(),
            color: "yellow".into(),
        },
    )
    .unwrap();
    let patched = highlights::update_highlight(
        &c.db,
        &h.id,
        HighlightPatch {
            color: Some("blue".into()),
            note_id: None,
        },
    )
    .unwrap();
    assert_eq!(patched.color, "blue");
}

#[test]
fn update_can_set_and_clear_note_id() {
    let mut c = ctx();
    let book_id = seed_book(&mut c);
    // Seed a notes row so the FK in highlights.note_id resolves.
    // The notes::upsert_note command doesn't exist yet in Task M1,
    // so use raw SQL. Task N1 can later refactor this to use the API.
    c.db.conn().execute(
        "INSERT INTO notes (id, book_id, content_json, content_md, created_at, updated_at)
         VALUES ('note-x', ?1, '{}', '', 0, 0)",
        rusqlite::params![&book_id],
    ).unwrap();
    let h = highlights::create_highlight(
        &c.db,
        NewHighlight {
            book_id,
            location: "loc".into(),
            text: "text".into(),
            color: "yellow".into(),
        },
    )
    .unwrap();
    let set = highlights::update_highlight(
        &c.db,
        &h.id,
        HighlightPatch {
            color: None,
            note_id: Some(NoteIdUpdate::Set("note-x".into())),
        },
    )
    .unwrap();
    assert_eq!(set.note_id.as_deref(), Some("note-x"));
    let cleared = highlights::update_highlight(
        &c.db,
        &h.id,
        HighlightPatch {
            color: None,
            note_id: Some(NoteIdUpdate::Clear),
        },
    )
    .unwrap();
    assert!(cleared.note_id.is_none());
}

#[test]
fn delete_removes_and_missing_errors() {
    let mut c = ctx();
    let book_id = seed_book(&mut c);
    let h = highlights::create_highlight(
        &c.db,
        NewHighlight {
            book_id: book_id.clone(),
            location: "loc".into(),
            text: "text".into(),
            color: "yellow".into(),
        },
    )
    .unwrap();
    highlights::delete_highlight(&c.db, &h.id).unwrap();
    assert_eq!(highlights::list_highlights(&c.db, &book_id).unwrap().len(), 0);
    assert!(highlights::delete_highlight(&c.db, "nope").is_err());
}

#[test]
fn create_rejects_unknown_book() {
    let c = ctx();
    let res = highlights::create_highlight(
        &c.db,
        NewHighlight {
            book_id: "nope".into(),
            location: "loc".into(),
            text: "text".into(),
            color: "yellow".into(),
        },
    );
    assert!(res.is_err());
}
```

- [ ] **Step 3: Run test → fail**

```bash
cd src-tauri && cargo test --test highlights
```

- [ ] **Step 4: Implement**

Create `src-tauri/src/commands/highlights.rs`:

```rust
use crate::db::models::{Highlight, HighlightPatch, NewHighlight, NoteIdUpdate};
use crate::db::queries::now_ms;
use crate::db::Db;
use crate::error::{AppError, AppResult};
use rusqlite::params;
use uuid::Uuid;

const VALID_COLORS: &[&str] = &["yellow", "green", "blue", "pink", "underline"];

pub fn list_highlights(db: &Db, book_id: &str) -> AppResult<Vec<Highlight>> {
    let mut stmt = db.conn().prepare(
        "SELECT id, book_id, location, text, color, note_id, created_at, updated_at
         FROM highlights WHERE book_id = ?1 ORDER BY created_at ASC",
    )?;
    let rows = stmt
        .query_map(params![book_id], |r| {
            Ok(Highlight {
                id: r.get(0)?,
                book_id: r.get(1)?,
                location: r.get(2)?,
                text: r.get(3)?,
                color: r.get(4)?,
                note_id: r.get(5)?,
                created_at: r.get(6)?,
                updated_at: r.get(7)?,
            })
        })?
        .collect::<Result<Vec<_>, _>>()?;
    Ok(rows)
}

pub fn create_highlight(db: &Db, input: NewHighlight) -> AppResult<Highlight> {
    if input.text.trim().is_empty() {
        return Err(AppError::Invalid("text empty".into()));
    }
    if input.location.trim().is_empty() {
        return Err(AppError::Invalid("location empty".into()));
    }
    if !VALID_COLORS.contains(&input.color.as_str()) {
        return Err(AppError::Invalid(format!("invalid color: {}", input.color)));
    }
    ensure_book_exists(db, &input.book_id)?;
    let id = Uuid::new_v4().to_string();
    let now = now_ms();
    db.conn().execute(
        "INSERT INTO highlights (id, book_id, location, text, color, note_id, created_at, updated_at)
         VALUES (?1, ?2, ?3, ?4, ?5, NULL, ?6, ?6)",
        params![id, input.book_id, input.location, input.text, input.color, now],
    )?;
    get_highlight(db, &id)?.ok_or_else(|| AppError::NotFound(id))
}

pub fn update_highlight(db: &Db, id: &str, patch: HighlightPatch) -> AppResult<Highlight> {
    let existing = get_highlight(db, id)?
        .ok_or_else(|| AppError::NotFound(format!("highlight {id}")))?;
    let new_color = match patch.color {
        Some(c) => {
            if !VALID_COLORS.contains(&c.as_str()) {
                return Err(AppError::Invalid(format!("invalid color: {c}")));
            }
            c
        }
        None => existing.color.clone(),
    };
    let new_note_id: Option<String> = match patch.note_id {
        None => existing.note_id.clone(),
        Some(NoteIdUpdate::Set(s)) => Some(s),
        Some(NoteIdUpdate::Clear) => None,
    };
    db.conn().execute(
        "UPDATE highlights SET color = ?1, note_id = ?2, updated_at = ?3 WHERE id = ?4",
        params![new_color, new_note_id, now_ms(), id],
    )?;
    get_highlight(db, id)?.ok_or_else(|| AppError::NotFound(id.into()))
}

pub fn delete_highlight(db: &Db, id: &str) -> AppResult<()> {
    let affected = db
        .conn()
        .execute("DELETE FROM highlights WHERE id = ?1", params![id])?;
    if affected == 0 {
        return Err(AppError::NotFound(format!("highlight {id}")));
    }
    Ok(())
}

fn get_highlight(db: &Db, id: &str) -> AppResult<Option<Highlight>> {
    let mut stmt = db.conn().prepare(
        "SELECT id, book_id, location, text, color, note_id, created_at, updated_at
         FROM highlights WHERE id = ?1",
    )?;
    let mut rows = stmt.query(params![id])?;
    if let Some(row) = rows.next()? {
        Ok(Some(Highlight {
            id: row.get(0)?,
            book_id: row.get(1)?,
            location: row.get(2)?,
            text: row.get(3)?,
            color: row.get(4)?,
            note_id: row.get(5)?,
            created_at: row.get(6)?,
            updated_at: row.get(7)?,
        }))
    } else {
        Ok(None)
    }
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
```

Add to `src-tauri/src/commands/mod.rs`:

```rust
pub mod highlights;
pub mod notes;
```

Create stub `src-tauri/src/commands/notes.rs`:

```rust
// Populated in Task N1.
```

- [ ] **Step 5: Run test → pass**

```bash
cd src-tauri && cargo test --test highlights
```

Expected: 7 passed.

- [ ] **Step 6: Commit**

```bash
git add src-tauri/src/commands src-tauri/src/db/models.rs src-tauri/tests/highlights.rs
git commit -m "feat(rust): highlights CRUD with color validation"
```

---

## Phase N — Rust Notes CRUD

### Task N1: Note model + CRUD

**Files:**
- Modify: `src-tauri/src/db/models.rs`
- Replace: `src-tauri/src/commands/notes.rs`
- Test: `src-tauri/tests/notes.rs`

- [ ] **Step 1: Extend models**

Append to `src-tauri/src/db/models.rs`:

```rust
#[derive(Debug, Clone, Serialize, Deserialize, PartialEq)]
#[serde(rename_all = "camelCase")]
pub struct Note {
    pub id: String,
    pub book_id: String,
    pub content_json: String,
    pub content_md: String,
    pub created_at: i64,
    pub updated_at: i64,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct NoteInput {
    pub id: Option<String>,
    pub book_id: String,
    pub content_json: String,
    pub content_md: String,
}
```

- [ ] **Step 2: Write failing test**

Create `src-tauri/tests/notes.rs`:

```rust
mod common;

use common::{ctx, fixtures_dir};
use epub_reader_tauri::commands::{library, notes};
use epub_reader_tauri::db::models::NoteInput;

fn seed_book(c: &mut common::TestCtx) -> String {
    library::import_book(
        &mut c.db,
        c.data_dir.path(),
        &fixtures_dir().join("sample.txt"),
    )
    .unwrap()
    .id
}

fn doc(text: &str) -> (String, String) {
    let json = format!(r#"{{"type":"doc","content":[{{"type":"paragraph","content":[{{"type":"text","text":"{text}"}}]}}]}}"#);
    let md = text.to_string();
    (json, md)
}

#[test]
fn upsert_inserts_when_id_none() {
    let mut c = ctx();
    let book_id = seed_book(&mut c);
    let (j, m) = doc("hello");
    let n = notes::upsert_note(
        &c.db,
        NoteInput {
            id: None,
            book_id: book_id.clone(),
            content_json: j.clone(),
            content_md: m.clone(),
        },
    )
    .unwrap();
    assert_eq!(n.book_id, book_id);
    assert_eq!(n.content_md, "hello");
    assert!(!n.id.is_empty());
    let list = notes::list_notes(&c.db, &book_id).unwrap();
    assert_eq!(list.len(), 1);
}

#[test]
fn upsert_updates_when_id_provided() {
    let mut c = ctx();
    let book_id = seed_book(&mut c);
    let (j1, m1) = doc("first");
    let first = notes::upsert_note(
        &c.db,
        NoteInput {
            id: None,
            book_id: book_id.clone(),
            content_json: j1,
            content_md: m1,
        },
    )
    .unwrap();
    let (j2, m2) = doc("second");
    let updated = notes::upsert_note(
        &c.db,
        NoteInput {
            id: Some(first.id.clone()),
            book_id: book_id.clone(),
            content_json: j2,
            content_md: m2.clone(),
        },
    )
    .unwrap();
    assert_eq!(updated.id, first.id);
    assert_eq!(updated.content_md, "second");
    assert_eq!(notes::list_notes(&c.db, &book_id).unwrap().len(), 1);
}

#[test]
fn get_returns_none_for_missing() {
    let c = ctx();
    assert!(notes::get_note(&c.db, "nope").unwrap().is_none());
}

#[test]
fn delete_removes_row() {
    let mut c = ctx();
    let book_id = seed_book(&mut c);
    let (j, m) = doc("x");
    let n = notes::upsert_note(
        &c.db,
        NoteInput {
            id: None,
            book_id: book_id.clone(),
            content_json: j,
            content_md: m,
        },
    )
    .unwrap();
    notes::delete_note(&c.db, &n.id).unwrap();
    assert!(notes::get_note(&c.db, &n.id).unwrap().is_none());
    assert!(notes::delete_note(&c.db, "nope").is_err());
}

#[test]
fn upsert_rejects_unknown_book() {
    let c = ctx();
    let (j, m) = doc("x");
    let res = notes::upsert_note(
        &c.db,
        NoteInput {
            id: None,
            book_id: "nope".into(),
            content_json: j,
            content_md: m,
        },
    );
    assert!(res.is_err());
}
```

- [ ] **Step 3: Run test → fail**

```bash
cd src-tauri && cargo test --test notes
```

- [ ] **Step 4: Implement**

Replace `src-tauri/src/commands/notes.rs`:

```rust
use crate::db::models::{Note, NoteInput};
use crate::db::queries::now_ms;
use crate::db::Db;
use crate::error::{AppError, AppResult};
use rusqlite::params;
use uuid::Uuid;

pub fn list_notes(db: &Db, book_id: &str) -> AppResult<Vec<Note>> {
    let mut stmt = db.conn().prepare(
        "SELECT id, book_id, content_json, content_md, created_at, updated_at
         FROM notes WHERE book_id = ?1 ORDER BY updated_at DESC",
    )?;
    let rows = stmt
        .query_map(params![book_id], |r| {
            Ok(Note {
                id: r.get(0)?,
                book_id: r.get(1)?,
                content_json: r.get(2)?,
                content_md: r.get(3)?,
                created_at: r.get(4)?,
                updated_at: r.get(5)?,
            })
        })?
        .collect::<Result<Vec<_>, _>>()?;
    Ok(rows)
}

pub fn get_note(db: &Db, id: &str) -> AppResult<Option<Note>> {
    let mut stmt = db.conn().prepare(
        "SELECT id, book_id, content_json, content_md, created_at, updated_at
         FROM notes WHERE id = ?1",
    )?;
    let mut rows = stmt.query(params![id])?;
    if let Some(r) = rows.next()? {
        Ok(Some(Note {
            id: r.get(0)?,
            book_id: r.get(1)?,
            content_json: r.get(2)?,
            content_md: r.get(3)?,
            created_at: r.get(4)?,
            updated_at: r.get(5)?,
        }))
    } else {
        Ok(None)
    }
}

pub fn upsert_note(db: &Db, input: NoteInput) -> AppResult<Note> {
    ensure_book_exists(db, &input.book_id)?;
    let now = now_ms();
    let id = match input.id {
        Some(existing) => {
            let affected = db.conn().execute(
                "UPDATE notes SET content_json = ?1, content_md = ?2, updated_at = ?3
                 WHERE id = ?4 AND book_id = ?5",
                params![
                    input.content_json,
                    input.content_md,
                    now,
                    existing,
                    input.book_id
                ],
            )?;
            if affected == 0 {
                return Err(AppError::NotFound(format!("note {existing}")));
            }
            existing
        }
        None => {
            let new_id = Uuid::new_v4().to_string();
            db.conn().execute(
                "INSERT INTO notes (id, book_id, content_json, content_md, created_at, updated_at)
                 VALUES (?1, ?2, ?3, ?4, ?5, ?5)",
                params![new_id, input.book_id, input.content_json, input.content_md, now],
            )?;
            new_id
        }
    };
    get_note(db, &id)?.ok_or_else(|| AppError::NotFound(id))
}

pub fn delete_note(db: &Db, id: &str) -> AppResult<()> {
    let affected = db
        .conn()
        .execute("DELETE FROM notes WHERE id = ?1", params![id])?;
    if affected == 0 {
        return Err(AppError::NotFound(format!("note {id}")));
    }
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
```

- [ ] **Step 5: Run test → pass**

```bash
cd src-tauri && cargo test --test notes
```

Expected: 5 passed.

- [ ] **Step 6: Commit**

```bash
git add src-tauri/src/commands/notes.rs src-tauri/src/db/models.rs src-tauri/tests/notes.rs
git commit -m "feat(rust): notes CRUD with upsert"
```

---

## Phase O — Markdown Export / Import

### Task O1: `export_notes_markdown` + `import_notes_markdown`

**Files:**
- Modify: `src-tauri/src/commands/notes.rs`
- Modify: `src-tauri/tests/notes.rs`

Simplicity decision: export concatenates all notes' `content_md` separated by `\n\n---\n\n`. Import treats the entire input string as ONE new note — no parsing. If the user needs multi-note import, they can import separately. YAGNI.

- [ ] **Step 1: Write failing tests**

Append to `src-tauri/tests/notes.rs`:

```rust
#[test]
fn export_markdown_concatenates_notes() {
    let mut c = ctx();
    let book_id = seed_book(&mut c);
    let (j1, _) = doc("a");
    let (j2, _) = doc("b");
    notes::upsert_note(
        &c.db,
        NoteInput {
            id: None,
            book_id: book_id.clone(),
            content_json: j1,
            content_md: "first note".into(),
        },
    )
    .unwrap();
    notes::upsert_note(
        &c.db,
        NoteInput {
            id: None,
            book_id: book_id.clone(),
            content_json: j2,
            content_md: "second note".into(),
        },
    )
    .unwrap();
    let md = notes::export_notes_markdown(&c.db, &book_id).unwrap();
    assert!(md.contains("first note"));
    assert!(md.contains("second note"));
    assert!(md.contains("---"));
}

#[test]
fn export_markdown_empty_for_no_notes() {
    let mut c = ctx();
    let book_id = seed_book(&mut c);
    let md = notes::export_notes_markdown(&c.db, &book_id).unwrap();
    assert_eq!(md, "");
}

#[test]
fn import_markdown_creates_single_note() {
    let mut c = ctx();
    let book_id = seed_book(&mut c);
    let created = notes::import_notes_markdown(
        &c.db,
        &book_id,
        "# Imported\n\nSome body text.",
    )
    .unwrap();
    assert_eq!(created.len(), 1);
    assert!(created[0].content_md.contains("Imported"));
    let all = notes::list_notes(&c.db, &book_id).unwrap();
    assert_eq!(all.len(), 1);
}

#[test]
fn import_markdown_rejects_unknown_book() {
    let c = ctx();
    assert!(notes::import_notes_markdown(&c.db, "nope", "x").is_err());
}
```

- [ ] **Step 2: Run → fail**

```bash
cd src-tauri && cargo test --test notes
```

- [ ] **Step 3: Implement**

Append to `src-tauri/src/commands/notes.rs`:

```rust
pub fn export_notes_markdown(db: &Db, book_id: &str) -> AppResult<String> {
    let notes = list_notes(db, book_id)?;
    let mds: Vec<String> = notes.into_iter().map(|n| n.content_md).collect();
    Ok(mds.join("\n\n---\n\n"))
}

pub fn import_notes_markdown(db: &Db, book_id: &str, md: &str) -> AppResult<Vec<Note>> {
    ensure_book_exists(db, book_id)?;
    // Minimal JSON representation: wrap the markdown in a doc with a single codeBlock-free paragraph.
    // The frontend Tiptap editor will parse it into a real doc on next edit.
    let content_json = format!(
        r#"{{"type":"doc","content":[{{"type":"paragraph","content":[{{"type":"text","text":{}}}]}}]}}"#,
        serde_json::to_string(md)?
    );
    let note = upsert_note(
        db,
        NoteInput {
            id: None,
            book_id: book_id.to_string(),
            content_json,
            content_md: md.to_string(),
        },
    )?;
    Ok(vec![note])
}
```

- [ ] **Step 4: Run → pass**

```bash
cd src-tauri && cargo test --test notes
```

Expected: 9 passed (5 previous + 4 new).

- [ ] **Step 5: Commit**

```bash
git add src-tauri/src/commands/notes.rs src-tauri/tests/notes.rs
git commit -m "feat(rust): notes markdown export/import"
```

---

## Phase P — Wire into Tauri

### Task P1: Register new `#[tauri::command]` handlers

**Files:**
- Modify: `src-tauri/src/lib.rs`

- [ ] **Step 1: Add handlers**

In `src-tauri/src/lib.rs`, within the same module where the existing commands live, add:

```rust
use epub_reader_tauri::commands::{highlights as hl_cmd, notes as nt_cmd};
use epub_reader_tauri::db::models::{Highlight, HighlightPatch, NewHighlight, Note, NoteInput};

#[tauri::command]
fn list_highlights(state: State<'_, AppState>, book_id: String) -> AppResult<Vec<Highlight>> {
    let db = lock_db(&state)?;
    hl_cmd::list_highlights(&db, &book_id)
}

#[tauri::command]
fn create_highlight(state: State<'_, AppState>, input: NewHighlight) -> AppResult<Highlight> {
    let db = lock_db(&state)?;
    hl_cmd::create_highlight(&db, input)
}

#[tauri::command]
fn update_highlight(
    state: State<'_, AppState>,
    id: String,
    patch: HighlightPatch,
) -> AppResult<Highlight> {
    let db = lock_db(&state)?;
    hl_cmd::update_highlight(&db, &id, patch)
}

#[tauri::command]
fn delete_highlight(state: State<'_, AppState>, id: String) -> AppResult<()> {
    let db = lock_db(&state)?;
    hl_cmd::delete_highlight(&db, &id)
}

#[tauri::command]
fn list_notes(state: State<'_, AppState>, book_id: String) -> AppResult<Vec<Note>> {
    let db = lock_db(&state)?;
    nt_cmd::list_notes(&db, &book_id)
}

#[tauri::command]
fn get_note(state: State<'_, AppState>, id: String) -> AppResult<Option<Note>> {
    let db = lock_db(&state)?;
    nt_cmd::get_note(&db, &id)
}

#[tauri::command]
fn upsert_note(state: State<'_, AppState>, input: NoteInput) -> AppResult<Note> {
    let db = lock_db(&state)?;
    nt_cmd::upsert_note(&db, input)
}

#[tauri::command]
fn delete_note(state: State<'_, AppState>, id: String) -> AppResult<()> {
    let db = lock_db(&state)?;
    nt_cmd::delete_note(&db, &id)
}

#[tauri::command]
fn export_notes_markdown(state: State<'_, AppState>, book_id: String) -> AppResult<String> {
    let db = lock_db(&state)?;
    nt_cmd::export_notes_markdown(&db, &book_id)
}

#[tauri::command]
fn import_notes_markdown(
    state: State<'_, AppState>,
    book_id: String,
    md: String,
) -> AppResult<Vec<Note>> {
    let db = lock_db(&state)?;
    nt_cmd::import_notes_markdown(&db, &book_id, &md)
}
```

> NOTE: adapt `use` paths to however Phase G structured `lib.rs` — the existing handlers already import from `epub_reader_tauri::commands`, so follow that convention. `lock_db` is the helper Phase G added; reuse it.

Extend the `tauri::generate_handler![...]` macro call with the 10 new handlers alongside the existing 10.

- [ ] **Step 2: Run tests**

```bash
cd src-tauri && cargo test
```

Expected: 31 prior + 7 highlights + 9 notes = **47 Rust tests**, all green. `cargo check` clean.

- [ ] **Step 3: Commit**

```bash
git add src-tauri/src/lib.rs
git commit -m "feat(rust): wire highlights + notes commands into tauri"
```

---

## Phase Q — TS IPC Wrappers

### Task Q1: Types + IPC wrappers + tests

**Files:**
- Modify: `src/ipc/types.ts`
- Create: `src/ipc/highlights.ts`, `src/ipc/notes.ts`
- Test: `src/ipc/highlights.test.ts`, `src/ipc/notes.test.ts`

- [ ] **Step 1: Extend types**

Append to `src/ipc/types.ts`:

```ts
export type HighlightColor = "yellow" | "green" | "blue" | "pink" | "underline";

export interface Highlight {
  id: string;
  bookId: string;
  location: string;
  text: string;
  color: HighlightColor;
  noteId: string | null;
  createdAt: number;
  updatedAt: number;
}

export interface NewHighlight {
  bookId: string;
  location: string;
  text: string;
  color: HighlightColor;
}

// Rust's NoteIdUpdate enum uses #[serde(rename_all = "camelCase")], so
// the tag values are lowercase. Keep these in sync with Rust.
export type NoteIdUpdate =
  | { op: "set"; value: string }
  | { op: "clear" };

export interface HighlightPatch {
  color?: HighlightColor;
  noteId?: NoteIdUpdate;
}

export interface Note {
  id: string;
  bookId: string;
  contentJson: string;
  contentMd: string;
  createdAt: number;
  updatedAt: number;
}

export interface NoteInput {
  id?: string;
  bookId: string;
  contentJson: string;
  contentMd: string;
}
```

- [ ] **Step 2: Write failing tests**

Create `src/ipc/highlights.test.ts`:

```ts
import { describe, it, expect, vi, beforeEach } from "vitest";

vi.mock("@tauri-apps/api/core", () => ({ invoke: vi.fn() }));
import { invoke } from "@tauri-apps/api/core";
import * as hl from "./highlights";

describe("highlights ipc", () => {
  beforeEach(() => vi.mocked(invoke).mockReset());

  it("list/create/update/delete", async () => {
    vi.mocked(invoke).mockResolvedValue([]);
    await hl.listHighlights("b");
    await hl.createHighlight({ bookId: "b", location: "l", text: "t", color: "yellow" });
    await hl.updateHighlight("h1", { color: "blue" });
    await hl.deleteHighlight("h1");
    expect(invoke).toHaveBeenNthCalledWith(1, "list_highlights", { bookId: "b" });
    expect(invoke).toHaveBeenNthCalledWith(2, "create_highlight", {
      input: { bookId: "b", location: "l", text: "t", color: "yellow" },
    });
    expect(invoke).toHaveBeenNthCalledWith(3, "update_highlight", {
      id: "h1",
      patch: { color: "blue" },
    });
    expect(invoke).toHaveBeenNthCalledWith(4, "delete_highlight", { id: "h1" });
  });
});
```

Create `src/ipc/notes.test.ts`:

```ts
import { describe, it, expect, vi, beforeEach } from "vitest";

vi.mock("@tauri-apps/api/core", () => ({ invoke: vi.fn() }));
import { invoke } from "@tauri-apps/api/core";
import * as n from "./notes";

describe("notes ipc", () => {
  beforeEach(() => vi.mocked(invoke).mockReset());

  it("all commands map to the right tauri handler", async () => {
    vi.mocked(invoke).mockResolvedValue([]);
    await n.listNotes("b");
    await n.getNote("n1");
    await n.upsertNote({ bookId: "b", contentJson: "{}", contentMd: "hi" });
    await n.deleteNote("n1");
    await n.exportNotesMarkdown("b");
    await n.importNotesMarkdown("b", "# md");
    expect(invoke).toHaveBeenNthCalledWith(1, "list_notes", { bookId: "b" });
    expect(invoke).toHaveBeenNthCalledWith(2, "get_note", { id: "n1" });
    expect(invoke).toHaveBeenNthCalledWith(3, "upsert_note", {
      input: { bookId: "b", contentJson: "{}", contentMd: "hi" },
    });
    expect(invoke).toHaveBeenNthCalledWith(4, "delete_note", { id: "n1" });
    expect(invoke).toHaveBeenNthCalledWith(5, "export_notes_markdown", { bookId: "b" });
    expect(invoke).toHaveBeenNthCalledWith(6, "import_notes_markdown", {
      bookId: "b",
      md: "# md",
    });
  });
});
```

- [ ] **Step 3: Run → fail**

```bash
pnpm test src/ipc
```

- [ ] **Step 4: Implement**

Create `src/ipc/highlights.ts`:

```ts
import { call } from "./invoke";
import type { Highlight, HighlightPatch, NewHighlight } from "./types";

export const listHighlights = (bookId: string) =>
  call<Highlight[]>("list_highlights", { bookId });

export const createHighlight = (input: NewHighlight) =>
  call<Highlight>("create_highlight", { input });

export const updateHighlight = (id: string, patch: HighlightPatch) =>
  call<Highlight>("update_highlight", { id, patch });

export const deleteHighlight = (id: string) =>
  call<void>("delete_highlight", { id });
```

Create `src/ipc/notes.ts`:

```ts
import { call } from "./invoke";
import type { Note, NoteInput } from "./types";

export const listNotes = (bookId: string) => call<Note[]>("list_notes", { bookId });

export const getNote = (id: string) => call<Note | null>("get_note", { id });

export const upsertNote = (input: NoteInput) => call<Note>("upsert_note", { input });

export const deleteNote = (id: string) => call<void>("delete_note", { id });

export const exportNotesMarkdown = (bookId: string) =>
  call<string>("export_notes_markdown", { bookId });

export const importNotesMarkdown = (bookId: string, md: string) =>
  call<Note[]>("import_notes_markdown", { bookId, md });
```

- [ ] **Step 5: Run → pass**

```bash
pnpm test src/ipc
```

- [ ] **Step 6: Commit**

```bash
git add src/ipc
git commit -m "feat(ts): ipc wrappers for highlights + notes"
```

---

## Phase R — Tiptap NoteEditor

### Task R1: Install Tiptap + NoteEditor component

**Files:**
- Modify: `package.json`
- Create: `src/features/notebook/NoteEditor.tsx`, `src/features/notebook/NoteEditor.test.tsx`, `src/features/notebook/useNotes.ts`, `src/features/notebook/useNotes.test.tsx`

- [ ] **Step 1: Install deps**

```bash
pnpm add @tiptap/react @tiptap/starter-kit @tiptap/pm tiptap-markdown
```

Pin versions if compatibility issues arise.

- [ ] **Step 2: Write failing test for useNotes**

Create `src/features/notebook/useNotes.test.tsx`:

```tsx
import { describe, it, expect, vi } from "vitest";
import { renderHook, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";

vi.mock("../../ipc/notes", () => ({
  listNotes: vi.fn().mockResolvedValue([
    { id: "n1", bookId: "b", contentJson: "{}", contentMd: "hello", createdAt: 0, updatedAt: 0 },
  ]),
  upsertNote: vi.fn(),
  deleteNote: vi.fn(),
}));

import { useNotes } from "./useNotes";

function wrapper({ children }: { children: React.ReactNode }) {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return <QueryClientProvider client={qc}>{children}</QueryClientProvider>;
}

describe("useNotes", () => {
  it("lists notes for a book", async () => {
    const { result } = renderHook(() => useNotes("b"), { wrapper });
    await waitFor(() => expect(result.current.data).toBeDefined());
    expect(result.current.data).toHaveLength(1);
    expect(result.current.data![0].contentMd).toBe("hello");
  });
});
```

- [ ] **Step 3: Implement useNotes**

Create `src/features/notebook/useNotes.ts`:

```ts
import { useQuery, useQueryClient, useMutation } from "@tanstack/react-query";
import { deleteNote, listNotes, upsertNote } from "../../ipc/notes";
import type { Note, NoteInput } from "../../ipc/types";

export const NOTES_KEY = (bookId: string) => ["notes", bookId] as const;

export function useNotes(bookId: string) {
  return useQuery<Note[]>({
    queryKey: NOTES_KEY(bookId),
    queryFn: () => listNotes(bookId),
    enabled: !!bookId,
  });
}

export function useUpsertNote(bookId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (input: NoteInput) => upsertNote(input),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: NOTES_KEY(bookId) });
    },
  });
}

export function useDeleteNote(bookId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => deleteNote(id),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: NOTES_KEY(bookId) });
    },
  });
}
```

Run test → expect pass.

- [ ] **Step 4: Write failing test for NoteEditor**

Create `src/features/notebook/NoteEditor.test.tsx`:

```tsx
import { describe, it, expect, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { NoteEditor } from "./NoteEditor";

describe("NoteEditor", () => {
  it("renders initial markdown content", () => {
    render(
      <NoteEditor
        initialMarkdown="hello world"
        onChange={() => {}}
      />
    );
    // Tiptap renders inside a contenteditable div
    expect(screen.getByText(/hello world/)).toBeInTheDocument();
  });

  it("calls onChange with json+md when user types", async () => {
    const onChange = vi.fn();
    render(<NoteEditor initialMarkdown="" onChange={onChange} />);
    const editor = screen.getByRole("textbox");
    await userEvent.click(editor);
    await userEvent.type(editor, "hi");
    // onChange fires on each keystroke via Tiptap's onUpdate
    expect(onChange).toHaveBeenCalled();
    const lastCall = onChange.mock.calls[onChange.mock.calls.length - 1][0];
    expect(lastCall).toHaveProperty("json");
    expect(lastCall).toHaveProperty("markdown");
    expect(lastCall.markdown).toContain("hi");
  });
});
```

- [ ] **Step 5: Run → fail**

```bash
pnpm test src/features/notebook/NoteEditor.test.tsx
```

- [ ] **Step 6: Implement NoteEditor**

Create `src/features/notebook/NoteEditor.tsx`:

```tsx
import { useEditor, EditorContent } from "@tiptap/react";
import StarterKit from "@tiptap/starter-kit";
import { Markdown } from "tiptap-markdown";
import { useEffect } from "react";

interface Props {
  initialMarkdown: string;
  onChange: (payload: { json: string; markdown: string }) => void;
}

export function NoteEditor({ initialMarkdown, onChange }: Props) {
  const editor = useEditor({
    extensions: [StarterKit, Markdown],
    content: initialMarkdown,
    editorProps: {
      attributes: {
        role: "textbox",
        "aria-multiline": "true",
      },
    },
    onUpdate: ({ editor }) => {
      const json = JSON.stringify(editor.getJSON());
      const markdown = editor.storage.markdown.getMarkdown();
      onChange({ json, markdown });
    },
  });

  useEffect(() => {
    return () => {
      editor?.destroy();
    };
  }, [editor]);

  return <EditorContent editor={editor} />;
}
```

- [ ] **Step 7: Run → pass**

```bash
pnpm test src/features/notebook
```

Expected: useNotes (1) + NoteEditor (2) = 3 tests pass.

- [ ] **Step 8: Commit**

```bash
git add package.json pnpm-lock.yaml src/features/notebook/useNotes.ts src/features/notebook/useNotes.test.tsx src/features/notebook/NoteEditor.tsx src/features/notebook/NoteEditor.test.tsx
git commit -m "feat(ts): Tiptap NoteEditor + useNotes hook"
```

> NOTE: Tiptap's `starter-kit` is large. If the test environment fails to load it due to jsdom limitations (contenteditable quirks), an alternate approach is to mock the editor with a plain `<textarea>` in tests by using a `TiptapMock` component behind a feature flag. Only do this if the real Tiptap truly fails in jsdom — try the direct approach first.

---

## Phase S — Highlights + SelectionPopover + NotebookPanel + ReaderScreen wiring

### Task S1: useHighlights + SelectionPopover

**Files:**
- Create: `src/features/notebook/useHighlights.ts`, `src/features/notebook/useHighlights.test.tsx`
- Create: `src/features/reader/SelectionPopover.tsx`, `src/features/reader/SelectionPopover.test.tsx`

- [ ] **Step 1: Test useHighlights**

Create `src/features/notebook/useHighlights.test.tsx`:

```tsx
import { describe, it, expect, vi } from "vitest";
import { renderHook, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";

vi.mock("../../ipc/highlights", () => ({
  listHighlights: vi.fn().mockResolvedValue([
    { id: "h1", bookId: "b", location: "loc", text: "t", color: "yellow", noteId: null, createdAt: 0, updatedAt: 0 },
  ]),
  createHighlight: vi.fn(),
  updateHighlight: vi.fn(),
  deleteHighlight: vi.fn(),
}));

import { useHighlights } from "./useHighlights";

function wrapper({ children }: { children: React.ReactNode }) {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return <QueryClientProvider client={qc}>{children}</QueryClientProvider>;
}

describe("useHighlights", () => {
  it("lists highlights for a book", async () => {
    const { result } = renderHook(() => useHighlights("b"), { wrapper });
    await waitFor(() => expect(result.current.data).toBeDefined());
    expect(result.current.data).toHaveLength(1);
  });
});
```

- [ ] **Step 2: Implement useHighlights**

Create `src/features/notebook/useHighlights.ts`:

```ts
import { useQuery, useQueryClient, useMutation } from "@tanstack/react-query";
import {
  createHighlight,
  deleteHighlight,
  listHighlights,
  updateHighlight,
} from "../../ipc/highlights";
import type { Highlight, HighlightPatch, NewHighlight } from "../../ipc/types";

export const HIGHLIGHTS_KEY = (bookId: string) => ["highlights", bookId] as const;

export function useHighlights(bookId: string) {
  return useQuery<Highlight[]>({
    queryKey: HIGHLIGHTS_KEY(bookId),
    queryFn: () => listHighlights(bookId),
    enabled: !!bookId,
  });
}

export function useCreateHighlight(bookId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (input: NewHighlight) => createHighlight(input),
    onSuccess: () => qc.invalidateQueries({ queryKey: HIGHLIGHTS_KEY(bookId) }),
  });
}

export function useUpdateHighlight(bookId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ id, patch }: { id: string; patch: HighlightPatch }) =>
      updateHighlight(id, patch),
    onSuccess: () => qc.invalidateQueries({ queryKey: HIGHLIGHTS_KEY(bookId) }),
  });
}

export function useDeleteHighlight(bookId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => deleteHighlight(id),
    onSuccess: () => qc.invalidateQueries({ queryKey: HIGHLIGHTS_KEY(bookId) }),
  });
}
```

- [ ] **Step 3: Test SelectionPopover**

Create `src/features/reader/SelectionPopover.test.tsx`:

```tsx
import { describe, it, expect, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { SelectionPopover } from "./SelectionPopover";

describe("SelectionPopover", () => {
  it("renders 5 color buttons + Add note button when selection present", () => {
    render(
      <SelectionPopover
        selection={{ text: "hello", location: "loc" }}
        onHighlight={() => {}}
        onAddNote={() => {}}
        onDismiss={() => {}}
      />
    );
    expect(screen.getByRole("button", { name: /yellow/i })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /green/i })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /blue/i })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /pink/i })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /underline/i })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /add note/i })).toBeInTheDocument();
  });

  it("calls onHighlight with color when color clicked", async () => {
    const onHighlight = vi.fn();
    render(
      <SelectionPopover
        selection={{ text: "hello", location: "loc" }}
        onHighlight={onHighlight}
        onAddNote={() => {}}
        onDismiss={() => {}}
      />
    );
    await userEvent.click(screen.getByRole("button", { name: /yellow/i }));
    expect(onHighlight).toHaveBeenCalledWith("yellow");
  });

  it("renders nothing when selection is null", () => {
    const { container } = render(
      <SelectionPopover
        selection={null}
        onHighlight={() => {}}
        onAddNote={() => {}}
        onDismiss={() => {}}
      />
    );
    expect(container).toBeEmptyDOMElement();
  });
});
```

- [ ] **Step 4: Implement SelectionPopover**

Create `src/features/reader/SelectionPopover.tsx`:

```tsx
import type { HighlightColor } from "../../ipc/types";

interface Selection {
  text: string;
  location: string;
}

interface Props {
  selection: Selection | null;
  onHighlight: (color: HighlightColor) => void;
  onAddNote: () => void;
  onDismiss: () => void;
}

const COLORS: HighlightColor[] = ["yellow", "green", "blue", "pink", "underline"];

export function SelectionPopover({ selection, onHighlight, onAddNote }: Props) {
  if (!selection) return null;
  return (
    <div
      role="toolbar"
      aria-label="selection actions"
      style={{
        position: "absolute",
        top: 60,
        left: "50%",
        transform: "translateX(-50%)",
        display: "flex",
        gap: 8,
        padding: 8,
        background: "#fff",
        border: "1px solid #ddd",
        borderRadius: 6,
        boxShadow: "0 4px 12px rgba(0,0,0,0.08)",
        zIndex: 10,
      }}
    >
      {COLORS.map((c) => (
        <button
          key={c}
          type="button"
          aria-label={c}
          onClick={() => onHighlight(c)}
          style={{
            width: 28,
            height: 28,
            borderRadius: "50%",
            border: "1px solid #ccc",
            background: colorSwatch(c),
            cursor: "pointer",
          }}
        />
      ))}
      <button type="button" onClick={onAddNote}>
        Add note
      </button>
    </div>
  );
}

function colorSwatch(c: HighlightColor): string {
  switch (c) {
    case "yellow":
      return "#fff59d";
    case "green":
      return "#c8e6c9";
    case "blue":
      return "#bbdefb";
    case "pink":
      return "#f8bbd0";
    case "underline":
      return "repeating-linear-gradient(90deg, #000 0 4px, transparent 4px 8px)";
  }
}
```

- [ ] **Step 5: Run + commit**

```bash
pnpm test src/features
git add src/features/notebook/useHighlights.ts src/features/notebook/useHighlights.test.tsx src/features/reader/SelectionPopover.tsx src/features/reader/SelectionPopover.test.tsx
git commit -m "feat(ts): useHighlights + SelectionPopover with color picker"
```

---

### Task S2: NotebookPanel + ReaderScreen integration

**Files:**
- Create: `src/features/notebook/NotebookPanel.tsx`, `src/features/notebook/NotebookPanel.test.tsx`
- Modify: `src/features/reader/ReaderScreen.tsx`, `src/features/reader/ReaderScreen.test.tsx`
- Modify: `src/features/reader/foliateBridge.ts` (expose selection via a public handler)

- [ ] **Step 1: Test NotebookPanel**

Create `src/features/notebook/NotebookPanel.test.tsx`:

```tsx
import { describe, it, expect, vi } from "vitest";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";

vi.mock("../../ipc/notes", () => ({
  listNotes: vi.fn().mockResolvedValue([
    { id: "n1", bookId: "b", contentJson: "{}", contentMd: "first note", createdAt: 0, updatedAt: 0 },
  ]),
  upsertNote: vi.fn().mockResolvedValue({ id: "n1", bookId: "b", contentJson: "{}", contentMd: "edited", createdAt: 0, updatedAt: 1 }),
  deleteNote: vi.fn().mockResolvedValue(undefined),
  exportNotesMarkdown: vi.fn().mockResolvedValue("first note"),
  importNotesMarkdown: vi.fn().mockResolvedValue([]),
}));
vi.mock("./NoteEditor", () => ({
  NoteEditor: ({ initialMarkdown }: { initialMarkdown: string }) => (
    <div data-testid="editor-stub">{initialMarkdown}</div>
  ),
}));

import { NotebookPanel } from "./NotebookPanel";

function renderPanel(props?: Partial<React.ComponentProps<typeof NotebookPanel>>) {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={qc}>
      <NotebookPanel bookId="b" onClose={() => {}} {...props} />
    </QueryClientProvider>
  );
}

describe("NotebookPanel", () => {
  it("lists notes for the book", async () => {
    renderPanel();
    await waitFor(() => expect(screen.getByText("first note")).toBeInTheDocument());
  });

  it("has export and import buttons", async () => {
    renderPanel();
    await waitFor(() => screen.getByText("first note"));
    expect(screen.getByRole("button", { name: /export/i })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /import/i })).toBeInTheDocument();
  });

  it("calls onClose when close clicked", async () => {
    const onClose = vi.fn();
    renderPanel({ onClose });
    await waitFor(() => screen.getByText("first note"));
    await userEvent.click(screen.getByRole("button", { name: /close/i }));
    expect(onClose).toHaveBeenCalled();
  });
});
```

- [ ] **Step 2: Implement NotebookPanel**

Create `src/features/notebook/NotebookPanel.tsx`:

```tsx
import { useCallback, useState } from "react";
import {
  exportNotesMarkdown,
  importNotesMarkdown,
} from "../../ipc/notes";
import type { Note } from "../../ipc/types";
import { NoteEditor } from "./NoteEditor";
import { useDeleteNote, useNotes, useUpsertNote } from "./useNotes";

interface Props {
  bookId: string;
  onClose: () => void;
}

export function NotebookPanel({ bookId, onClose }: Props) {
  const { data: notes = [] } = useNotes(bookId);
  const upsert = useUpsertNote(bookId);
  const del = useDeleteNote(bookId);
  const [activeId, setActiveId] = useState<string | null>(null);

  const active = notes.find((n) => n.id === activeId) ?? null;

  const handleExport = useCallback(async () => {
    const md = await exportNotesMarkdown(bookId);
    await navigator.clipboard.writeText(md);
  }, [bookId]);

  const handleImport = useCallback(async () => {
    const md = await navigator.clipboard.readText();
    if (md) await importNotesMarkdown(bookId, md);
  }, [bookId]);

  return (
    <aside
      role="complementary"
      aria-label="Notebook"
      style={{
        position: "absolute",
        right: 0,
        top: 0,
        bottom: 0,
        width: 360,
        background: "#fff",
        borderLeft: "1px solid #eee",
        display: "flex",
        flexDirection: "column",
      }}
    >
      <header
        style={{
          display: "flex",
          justifyContent: "space-between",
          padding: 12,
          borderBottom: "1px solid #eee",
        }}
      >
        <strong>Notebook</strong>
        <div style={{ display: "flex", gap: 8 }}>
          <button type="button" onClick={handleExport}>
            Export
          </button>
          <button type="button" onClick={handleImport}>
            Import
          </button>
          <button type="button" onClick={onClose} aria-label="Close">
            ×
          </button>
        </div>
      </header>
      <div style={{ display: "flex", flex: 1, minHeight: 0 }}>
        <ul
          style={{
            listStyle: "none",
            margin: 0,
            padding: 8,
            width: 140,
            borderRight: "1px solid #eee",
            overflowY: "auto",
          }}
        >
          {notes.map((n: Note) => (
            <li key={n.id}>
              <button
                type="button"
                onClick={() => setActiveId(n.id)}
                style={{
                  width: "100%",
                  textAlign: "left",
                  padding: 6,
                  background: activeId === n.id ? "#f0f0f0" : "transparent",
                  border: 0,
                  cursor: "pointer",
                }}
              >
                {n.contentMd.slice(0, 40) || "(empty)"}
              </button>
            </li>
          ))}
        </ul>
        <div style={{ flex: 1, padding: 12, overflow: "auto" }}>
          {active ? (
            <NoteEditor
              initialMarkdown={active.contentMd}
              onChange={({ json, markdown }) => {
                upsert.mutate({
                  id: active.id,
                  bookId,
                  contentJson: json,
                  contentMd: markdown,
                });
              }}
            />
          ) : (
            <div style={{ color: "#888" }}>Select a note to edit</div>
          )}
          {active && (
            <button
              type="button"
              onClick={() => {
                del.mutate(active.id);
                setActiveId(null);
              }}
              style={{ marginTop: 12 }}
            >
              Delete note
            </button>
          )}
        </div>
      </div>
    </aside>
  );
}
```

- [ ] **Step 3: Modify ReaderScreen to wire selection + notebook**

Extend `src/features/reader/ReaderScreen.tsx` with:
- Local state for `selection: {text, location} | null`
- Local state for `notebookOpen: boolean`
- Listen to `FoliateBridge.selectionChanged` (via a new prop `onSelectionChanged` on `FoliateView`)
- When user picks a color: `createHighlight` via `useCreateHighlight(bookId)`
- When user clicks "Add note": upsert a new empty note, create highlight linked to that note, open NotebookPanel
- Add "Notebook" button to Toolbar that toggles panel

Also extend `FoliateView.tsx` to accept `onSelectionChanged?: (sel: { text: string; location: string }) => void` and wire it through the bridge.

Test updates: add a test that renders ReaderScreen, simulates a selection via a captured controller+selection-fire, clicks a color, asserts `createHighlight` mock called with the right payload.

This task is the integration-heavy one. Write a minimum of 2 new tests:
1. Clicking a color in SelectionPopover fires `createHighlight` with the selection text+location
2. Toggling Notebook button shows/hides NotebookPanel

- [ ] **Step 4: Commit**

```bash
git add -A
git commit -m "feat(ts): NotebookPanel + ReaderScreen wiring for highlights/notes"
```

---

## Final Verification

### Task Z1: Full suite + coverage

- [ ] `cd src-tauri && cargo test` — expect 47 passed (31 prior + 7 highlights + 9 notes)
- [ ] `pnpm test` — expect prior + all Plan 2 tests green
- [ ] `pnpm test:coverage` — functions ≥ 70%
- [ ] `pnpm exec tsc --noEmit` — clean
- [ ] Manual smoke (optional): `pnpm tauri dev`, open a book, select text, highlight, add note, export, verify clipboard content

Plan 2 complete when all gates green.
