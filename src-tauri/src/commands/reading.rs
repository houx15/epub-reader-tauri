use crate::db::models::ReadingPosition;
use crate::db::Db;
use crate::error::AppResult;

pub fn get_position(_db: &Db, _book_id: &str) -> AppResult<Option<ReadingPosition>> {
    Ok(None)
}
