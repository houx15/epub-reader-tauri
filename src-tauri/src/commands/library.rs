use crate::db::models::{Book, BookSummary, OpenedBook};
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
    let _ = data_dir; // reserved for future cover refresh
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
