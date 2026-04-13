use epub_reader_tauri::db::models::*;

#[test]
fn book_serializes_to_camel_case_with_snake_unchanged() {
    let b = Book {
        id: "x".into(),
        file_path: "/tmp/a.epub".into(),
        file_hash: "hh".into(),
        format: "epub".into(),
        title: "T".into(),
        author: Some("A".into()),
        cover_path: None,
        added_at: 1,
        last_opened_at: None,
    };
    let json = serde_json::to_string(&b).unwrap();
    assert!(json.contains(r#""filePath":"/tmp/a.epub""#));
    assert!(json.contains(r#""lastOpenedAt":null"#));
}

#[test]
fn reading_position_roundtrip() {
    let p = ReadingPosition {
        book_id: "b".into(),
        location: "epubcfi(/6/4)".into(),
        progress: 0.37,
        updated_at: 100,
    };
    let json = serde_json::to_string(&p).unwrap();
    let back: ReadingPosition = serde_json::from_str(&json).unwrap();
    assert_eq!(back.location, p.location);
    assert!((back.progress - 0.37).abs() < 1e-9);
}
