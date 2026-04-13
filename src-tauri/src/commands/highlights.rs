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
         VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?7)",
        params![id, input.book_id, input.location, input.text, input.color, input.note_id, now],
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
