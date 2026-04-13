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

pub fn export_notes_markdown(db: &Db, book_id: &str) -> AppResult<String> {
    let notes = list_notes(db, book_id)?;
    let mds: Vec<String> = notes.into_iter().map(|n| n.content_md).collect();
    Ok(mds.join("\n\n---\n\n"))
}

pub fn import_notes_markdown(db: &Db, book_id: &str, md: &str) -> AppResult<Vec<Note>> {
    ensure_book_exists(db, book_id)?;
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
