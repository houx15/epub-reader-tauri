use crate::db::models::ParsedMetadata;
use crate::error::AppResult;
use encoding_rs::{GBK, UTF_8};

pub fn parse(bytes: &[u8], filename: &str) -> AppResult<ParsedMetadata> {
    let text = decode(bytes);
    let title_line = text
        .lines()
        .map(|l| l.trim())
        .find(|l| !l.is_empty())
        .map(|s| s.to_string());
    let title = title_line
        .filter(|s| !s.is_empty())
        .unwrap_or_else(|| {
            filename
                .rsplit_once('.')
                .map(|(stem, _)| stem.to_string())
                .unwrap_or_else(|| filename.to_string())
        });
    let title: String = title.chars().take(100).collect();
    Ok(ParsedMetadata {
        title,
        author: None,
        cover_bytes: None,
        cover_ext: None,
        format: "txt".into(),
    })
}

fn decode(bytes: &[u8]) -> String {
    let (out, _enc, had_errors) = UTF_8.decode(bytes);
    if !had_errors {
        return out.into_owned();
    }
    let (out, _enc, _) = GBK.decode(bytes);
    out.into_owned()
}
