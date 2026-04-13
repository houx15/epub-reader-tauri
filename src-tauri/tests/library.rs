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
