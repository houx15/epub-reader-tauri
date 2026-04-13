use crate::db::{
    models::{DaySeconds, ReadingStats},
    Db,
};
use crate::error::AppError;

pub fn get_reading_stats(db: &Db, today: &str) -> Result<ReadingStats, AppError> {
    let conn = db.conn();

    let (total, days): (i64, i64) = conn.query_row(
        "SELECT COALESCE(SUM(seconds_read),0), COUNT(DISTINCT day) FROM reading_sessions",
        [],
        |r| Ok((r.get(0)?, r.get(1)?)),
    )?;

    let mut last7: Vec<DaySeconds> = Vec::with_capacity(7);
    for i in (0..7).rev() {
        let offset = format!("-{i} days");
        let day: String = conn.query_row(
            "SELECT date(?1, ?2)",
            rusqlite::params![today, offset],
            |r| r.get(0),
        )?;
        let seconds: i64 = conn.query_row(
            "SELECT COALESCE(SUM(seconds_read),0) FROM reading_sessions WHERE day = ?1",
            [&day],
            |r| r.get(0),
        )?;
        last7.push(DaySeconds { day, seconds });
    }

    Ok(ReadingStats {
        total_seconds: total,
        days_read: days,
        last7,
    })
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::db::Db;

    fn db() -> Db {
        let d = Db::open_in_memory().unwrap();
        d.run_migrations().unwrap();
        d.conn()
            .execute(
                "INSERT INTO books (id,title,author,format,file_path,file_hash,added_at) VALUES ('b','T','A','epub','/x','h',0)",
                [],
            )
            .unwrap();
        d
    }

    fn seed(d: &Db, day: &str, secs: i64) {
        d.conn()
            .execute(
                "INSERT INTO reading_sessions (book_id, day, seconds_read) VALUES ('b', ?1, ?2)",
                rusqlite::params![day, secs],
            )
            .unwrap();
    }

    #[test]
    fn empty_stats() {
        let d = db();
        let s = get_reading_stats(&d, "2026-04-13").unwrap();
        assert_eq!(s.total_seconds, 0);
        assert_eq!(s.days_read, 0);
        assert_eq!(s.last7.len(), 7);
        assert!(s.last7.iter().all(|d| d.seconds == 0));
        assert_eq!(s.last7.first().unwrap().day, "2026-04-07");
        assert_eq!(s.last7.last().unwrap().day, "2026-04-13");
    }

    #[test]
    fn totals_and_series() {
        let d = db();
        seed(&d, "2026-04-10", 300);
        seed(&d, "2026-04-13", 600);
        seed(&d, "2026-03-01", 900);
        let s = get_reading_stats(&d, "2026-04-13").unwrap();
        assert_eq!(s.total_seconds, 1800);
        assert_eq!(s.days_read, 3);
        let series: Vec<i64> = s.last7.iter().map(|d| d.seconds).collect();
        assert_eq!(series, vec![0, 0, 0, 300, 0, 0, 600]);
    }
}
