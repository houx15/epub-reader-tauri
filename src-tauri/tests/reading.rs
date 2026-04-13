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
