use crate::db::models::ParsedMetadata;
use crate::error::{AppError, AppResult};
use lopdf::Document;

pub fn parse(bytes: &[u8], filename: &str) -> AppResult<ParsedMetadata> {
    let doc = Document::load_mem(bytes)
        .map_err(|e| AppError::Parse(format!("pdf: {e}")))?;
    let (title, author) = extract_info(&doc);
    let title = title.unwrap_or_else(|| filename_stem(filename));
    Ok(ParsedMetadata {
        title,
        author,
        cover_bytes: None,
        cover_ext: None,
        format: "pdf".into(),
    })
}

fn extract_info(doc: &Document) -> (Option<String>, Option<String>) {
    let Ok(info_ref) = doc.trailer.get(b"Info") else {
        return (None, None);
    };
    let Ok(info_obj) = info_ref.as_reference().and_then(|r| doc.get_object(r)) else {
        return (None, None);
    };
    let Ok(dict) = info_obj.as_dict() else {
        return (None, None);
    };
    let get = |k: &[u8]| {
        dict.get(k)
            .ok()
            .and_then(|o| o.as_str().ok())
            .and_then(|b| std::str::from_utf8(b).ok())
            .map(|s| s.trim().to_string())
            .filter(|s| !s.is_empty())
    };
    (get(b"Title"), get(b"Author"))
}

fn filename_stem(filename: &str) -> String {
    filename
        .rsplit_once('.')
        .map(|(stem, _)| stem.to_string())
        .unwrap_or_else(|| filename.to_string())
}
