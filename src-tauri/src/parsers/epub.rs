use crate::db::models::ParsedMetadata;
use crate::error::{AppError, AppResult};

pub fn parse(_bytes: &[u8]) -> AppResult<ParsedMetadata> {
    Err(AppError::Parse("epub parser not implemented yet".into()))
}
