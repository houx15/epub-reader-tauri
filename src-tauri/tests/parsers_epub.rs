use epub_reader_tauri::parsers::epub;

const FIXTURE: &[u8] = include_bytes!("../../tests/fixtures/pride-and-prejudice.epub");

#[test]
fn parses_title_and_author_from_fixture() {
    let md = epub::parse(FIXTURE).expect("parse");
    assert!(md.title.to_lowercase().contains("pride"));
    assert!(md
        .author
        .as_deref()
        .unwrap_or("")
        .to_lowercase()
        .contains("austen"));
    assert_eq!(md.format, "epub");
}

#[test]
fn rejects_non_zip_input() {
    let bad: &[u8] = b"not an epub";
    assert!(epub::parse(bad).is_err());
}
