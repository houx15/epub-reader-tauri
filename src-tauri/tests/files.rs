mod common;

use common::{ctx, fixtures_dir};
use epub_reader_tauri::commands::{files, library};

#[test]
fn read_book_bytes_returns_file_contents() {
    let mut c = ctx();
    let path = fixtures_dir().join("sample.txt");
    let b = library::import_book(&mut c.db, c.data_dir.path(), &path).unwrap();
    let bytes = files::read_book_bytes(&c.db, &b.id).unwrap();
    let expected = std::fs::read(&path).unwrap();
    assert_eq!(bytes, expected);
}

#[test]
fn read_book_bytes_unknown_id_errors() {
    let c = ctx();
    assert!(files::read_book_bytes(&c.db, "nope").is_err());
}
