mod common;

use epub_reader_tauri::db::queries;

#[test]
fn file_hash_is_stable_and_hex() {
    let h1 = queries::sha256_hex(b"hello");
    let h2 = queries::sha256_hex(b"hello");
    let h3 = queries::sha256_hex(b"world");
    assert_eq!(h1, h2);
    assert_ne!(h1, h3);
    assert_eq!(h1.len(), 64);
    assert!(h1.chars().all(|c| c.is_ascii_hexdigit()));
}

#[test]
fn now_ms_monotonic() {
    let a = queries::now_ms();
    let b = queries::now_ms();
    assert!(b >= a);
}
