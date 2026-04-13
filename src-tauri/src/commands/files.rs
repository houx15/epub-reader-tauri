use crate::commands::library::get_book;
use crate::db::Db;
use crate::error::{AppError, AppResult};

pub fn read_book_bytes(db: &Db, book_id: &str) -> AppResult<Vec<u8>> {
    let book = get_book(db, book_id)?
        .ok_or_else(|| AppError::NotFound(format!("book {book_id}")))?;
    let bytes = std::fs::read(&book.file_path)?;
    Ok(bytes)
}
