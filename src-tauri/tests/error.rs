use epub_reader_tauri::error::AppError;

#[test]
fn serializes_not_found_with_variant_tag() {
    let err = AppError::NotFound("book:abc".into());
    let json = serde_json::to_string(&err).unwrap();
    assert_eq!(json, r#"{"kind":"NotFound","message":"book:abc"}"#);
}

#[test]
fn from_rusqlite_error_maps_to_db_variant() {
    let rusql_err = rusqlite::Error::QueryReturnedNoRows;
    let app_err: AppError = rusql_err.into();
    assert!(matches!(app_err, AppError::Db(_)));
}

#[test]
fn from_io_error_maps_to_io_variant() {
    let io_err = std::io::Error::new(std::io::ErrorKind::NotFound, "nope");
    let app_err: AppError = io_err.into();
    assert!(matches!(app_err, AppError::Io(_)));
}
