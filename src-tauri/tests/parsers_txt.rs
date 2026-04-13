use epub_reader_tauri::parsers::txt;

#[test]
fn extracts_title_from_first_non_empty_line_utf8() {
    let bytes = b"\n\n  Hello World  \nBy Someone\nBody\n";
    let md = txt::parse(bytes, "fallback.txt").unwrap();
    assert_eq!(md.title, "Hello World");
    assert_eq!(md.author, None);
    assert_eq!(md.format, "txt");
}

#[test]
fn falls_back_to_filename_when_empty() {
    let md = txt::parse(b"", "My Book.txt").unwrap();
    assert_eq!(md.title, "My Book");
}

#[test]
fn decodes_gbk_when_not_utf8() {
    // "你好" in GBK
    let bytes: &[u8] = &[0xc4, 0xe3, 0xba, 0xc3];
    let md = txt::parse(bytes, "x.txt").unwrap();
    assert_eq!(md.title, "你好");
}

#[test]
fn truncates_very_long_titles() {
    let long = "a".repeat(500);
    let md = txt::parse(long.as_bytes(), "x.txt").unwrap();
    assert!(md.title.chars().count() <= 100);
}
