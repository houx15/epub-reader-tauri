use crate::db::models::ParsedMetadata;
use crate::error::{AppError, AppResult};

pub fn parse(_bytes: &[u8], _filename: &str) -> AppResult<ParsedMetadata> {
    Err(AppError::Parse("pdf parser not implemented yet".into()))
}
