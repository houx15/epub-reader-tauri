use epub_reader_tauri::parsers::pdf;

const FIXTURE: &[u8] = include_bytes!("../../tests/fixtures/sample.pdf");

#[test]
fn parses_pdf_and_falls_back_to_filename() {
    let md = pdf::parse(FIXTURE, "sample.pdf").unwrap();
    assert!(!md.title.is_empty());
    assert_eq!(md.format, "pdf");
}

#[test]
fn rejects_non_pdf_input() {
    assert!(pdf::parse(b"not a pdf", "x.pdf").is_err());
}
