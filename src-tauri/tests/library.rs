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

#[test]
fn list_recent_orders_by_last_opened_then_added() {
    let mut c = ctx();
    let txt = fixtures_dir().join("sample.txt");
    let epub = fixtures_dir().join("pride-and-prejudice.epub");
    let b1 = library::import_book(&mut c.db, c.data_dir.path(), &txt).unwrap();
    let b2 = library::import_book(&mut c.db, c.data_dir.path(), &epub).unwrap();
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
