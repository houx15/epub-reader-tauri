use crate::db::models::ParsedMetadata;
use crate::error::{AppError, AppResult};
use std::path::Path;

pub mod epub;
pub mod pdf;
pub mod txt;

pub fn parse_file(path: &Path) -> AppResult<ParsedMetadata> {
    let bytes = std::fs::read(path)?;
    let filename = path
        .file_name()
        .and_then(|s| s.to_str())
        .unwrap_or("Untitled");
    let ext = path
        .extension()
        .and_then(|s| s.to_str())
        .map(|s| s.to_ascii_lowercase());
    match ext.as_deref() {
        Some("epub") => epub::parse(&bytes),
        Some("pdf") => pdf::parse(&bytes, filename),
        Some("txt") => txt::parse(&bytes, filename),
        other => Err(AppError::Invalid(format!(
            "unsupported format: {}",
            other.unwrap_or("")
        ))),
    }
}
