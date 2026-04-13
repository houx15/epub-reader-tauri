use crate::db::models::ParsedMetadata;
use crate::error::{AppError, AppResult};
use quick_xml::events::Event;
use quick_xml::Reader;
use std::io::{Cursor, Read};
use zip::ZipArchive;

pub fn parse(bytes: &[u8]) -> AppResult<ParsedMetadata> {
    let mut archive = ZipArchive::new(Cursor::new(bytes))
        .map_err(|e| AppError::Parse(format!("not a zip: {e}")))?;

    let container_xml = read_file(&mut archive, "META-INF/container.xml")?;
    let opf_path = extract_opf_path(&container_xml)?;
    let opf_xml = read_file(&mut archive, &opf_path)?;

    let (title, author, cover_item_id) = parse_opf_metadata(&opf_xml)?;

    let (cover_bytes, cover_ext) =
        extract_cover(&mut archive, &opf_xml, &opf_path, cover_item_id.as_deref())
            .unwrap_or((None, None));

    Ok(ParsedMetadata {
        title,
        author,
        cover_bytes,
        cover_ext,
        format: "epub".into(),
    })
}

fn read_file<R: std::io::Read + std::io::Seek>(
    archive: &mut ZipArchive<R>,
    name: &str,
) -> AppResult<String> {
    let mut file = archive
        .by_name(name)
        .map_err(|e| AppError::Parse(format!("missing {name}: {e}")))?;
    let mut s = String::new();
    file.read_to_string(&mut s)
        .map_err(|e| AppError::Parse(format!("read {name}: {e}")))?;
    Ok(s)
}

fn extract_opf_path(container_xml: &str) -> AppResult<String> {
    let mut reader = Reader::from_str(container_xml);
    reader.trim_text(true);
    let mut buf = Vec::new();
    loop {
        match reader.read_event_into(&mut buf) {
            Ok(Event::Empty(e)) | Ok(Event::Start(e)) => {
                if e.name().as_ref() == b"rootfile" {
                    for attr in e.attributes().flatten() {
                        if attr.key.as_ref() == b"full-path" {
                            return Ok(String::from_utf8_lossy(&attr.value).into_owned());
                        }
                    }
                }
            }
            Ok(Event::Eof) => break,
            Err(e) => return Err(AppError::Parse(format!("container xml: {e}"))),
            _ => {}
        }
        buf.clear();
    }
    Err(AppError::Parse("no rootfile in container.xml".into()))
}

fn parse_opf_metadata(opf: &str) -> AppResult<(String, Option<String>, Option<String>)> {
    let mut reader = Reader::from_str(opf);
    reader.trim_text(true);
    let mut buf = Vec::new();
    let mut title: Option<String> = None;
    let mut author: Option<String> = None;
    let mut cover_id: Option<String> = None;
    let mut in_title = false;
    let mut in_creator = false;

    let inspect_meta = |bytes: &quick_xml::events::BytesStart,
                        cover_id: &mut Option<String>| {
        if bytes.name().as_ref() != b"meta" || cover_id.is_some() {
            return;
        }
        let mut name_is_cover = false;
        let mut content: Option<String> = None;
        for attr in bytes.attributes().flatten() {
            if attr.key.as_ref() == b"name" && attr.value.as_ref() == b"cover" {
                name_is_cover = true;
            }
            if attr.key.as_ref() == b"content" {
                content = Some(String::from_utf8_lossy(&attr.value).into_owned());
            }
        }
        if name_is_cover {
            *cover_id = content;
        }
    };

    loop {
        match reader.read_event_into(&mut buf) {
            Ok(Event::Start(e)) => {
                match e.name().as_ref() {
                    b"dc:title" => in_title = true,
                    b"dc:creator" => in_creator = true,
                    _ => {}
                }
                inspect_meta(&e, &mut cover_id);
            }
            Ok(Event::Empty(e)) => {
                inspect_meta(&e, &mut cover_id);
            }
            Ok(Event::End(e)) => match e.name().as_ref() {
                b"dc:title" => in_title = false,
                b"dc:creator" => in_creator = false,
                _ => {}
            },
            Ok(Event::Text(t)) => {
                let text = t.unescape().unwrap_or_default().into_owned();
                if in_title && title.is_none() {
                    title = Some(text);
                } else if in_creator && author.is_none() {
                    author = Some(text);
                }
            }
            Ok(Event::Eof) => break,
            Err(e) => return Err(AppError::Parse(format!("opf: {e}"))),
            _ => {}
        }
        buf.clear();
    }

    let title = title.ok_or_else(|| AppError::Parse("opf missing dc:title".into()))?;
    Ok((title, author, cover_id))
}

fn extract_cover<R: std::io::Read + std::io::Seek>(
    archive: &mut ZipArchive<R>,
    opf_xml: &str,
    opf_path: &str,
    cover_id: Option<&str>,
) -> AppResult<(Option<Vec<u8>>, Option<String>)> {
    let Some(id) = cover_id else {
        return Ok((None, None));
    };
    let mut reader = Reader::from_str(opf_xml);
    reader.trim_text(true);
    let mut buf = Vec::new();
    let mut href: Option<String> = None;
    let check_item =
        |e: &quick_xml::events::BytesStart, id: &str, href: &mut Option<String>| -> bool {
            if e.name().as_ref() != b"item" {
                return false;
            }
            let mut this_id: Option<String> = None;
            let mut this_href: Option<String> = None;
            for attr in e.attributes().flatten() {
                match attr.key.as_ref() {
                    b"id" => {
                        this_id = Some(String::from_utf8_lossy(&attr.value).into_owned());
                    }
                    b"href" => {
                        this_href = Some(String::from_utf8_lossy(&attr.value).into_owned());
                    }
                    _ => {}
                }
            }
            if this_id.as_deref() == Some(id) {
                *href = this_href;
                true
            } else {
                false
            }
        };
    loop {
        match reader.read_event_into(&mut buf) {
            Ok(Event::Empty(e)) => {
                if check_item(&e, id, &mut href) {
                    break;
                }
            }
            Ok(Event::Start(e)) => {
                if check_item(&e, id, &mut href) {
                    break;
                }
            }
            Ok(Event::Eof) => break,
            Err(_) => break,
            _ => {}
        }
        buf.clear();
    }
    let Some(href) = href else {
        return Ok((None, None));
    };
    let opf_dir = std::path::Path::new(opf_path)
        .parent()
        .map(|p| p.to_string_lossy().into_owned())
        .unwrap_or_default();
    let full = if opf_dir.is_empty() {
        href.clone()
    } else {
        format!("{opf_dir}/{href}")
    };
    let mut file = archive
        .by_name(&full)
        .map_err(|e| AppError::Parse(format!("cover {full}: {e}")))?;
    let mut bytes = Vec::new();
    file.read_to_end(&mut bytes)
        .map_err(|e| AppError::Parse(format!("cover read: {e}")))?;
    let ext = href
        .rsplit_once('.')
        .map(|(_, e)| e.to_ascii_lowercase())
        .unwrap_or_else(|| "jpg".into());
    Ok((Some(bytes), Some(ext)))
}
