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
    let secs = std::time::SystemTime::now()
        .duration_since(std::time::UNIX_EPOCH)
        .map(|d| d.as_secs() as i64)
        .unwrap_or(0);
    let days = secs / 86_400;
    let (y, m, d) = days_to_ymd(days);
    format!("{y:04}-{m:02}-{d:02}")
}

fn days_to_ymd(mut days: i64) -> (i32, u32, u32) {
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
