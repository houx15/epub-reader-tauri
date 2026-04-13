mod common;

use common::{ctx, fixtures_dir};
use epub_reader_tauri::commands::{library, notes};
use epub_reader_tauri::db::models::NoteInput;

fn seed_book(c: &mut common::TestCtx) -> String {
    library::import_book(
        &mut c.db,
        c.data_dir.path(),
        &fixtures_dir().join("sample.txt"),
    )
    .unwrap()
    .id
}

fn doc(text: &str) -> (String, String) {
    let json = format!(
        r#"{{"type":"doc","content":[{{"type":"paragraph","content":[{{"type":"text","text":"{text}"}}]}}]}}"#
    );
    let md = text.to_string();
    (json, md)
}

#[test]
fn upsert_inserts_when_id_none() {
    let mut c = ctx();
    let book_id = seed_book(&mut c);
    let (j, m) = doc("hello");
    let n = notes::upsert_note(
        &c.db,
        NoteInput {
            id: None,
            book_id: book_id.clone(),
            content_json: j.clone(),
            content_md: m.clone(),
        },
    )
    .unwrap();
    assert_eq!(n.book_id, book_id);
    assert_eq!(n.content_md, "hello");
    assert!(!n.id.is_empty());
    let list = notes::list_notes(&c.db, &book_id).unwrap();
    assert_eq!(list.len(), 1);
}

#[test]
fn upsert_updates_when_id_provided() {
    let mut c = ctx();
    let book_id = seed_book(&mut c);
    let (j1, m1) = doc("first");
    let first = notes::upsert_note(
        &c.db,
        NoteInput {
            id: None,
            book_id: book_id.clone(),
            content_json: j1,
            content_md: m1,
        },
    )
    .unwrap();
    let (j2, m2) = doc("second");
    let updated = notes::upsert_note(
        &c.db,
        NoteInput {
            id: Some(first.id.clone()),
            book_id: book_id.clone(),
            content_json: j2,
            content_md: m2.clone(),
        },
    )
    .unwrap();
    assert_eq!(updated.id, first.id);
    assert_eq!(updated.content_md, "second");
    assert_eq!(notes::list_notes(&c.db, &book_id).unwrap().len(), 1);
}

#[test]
fn get_returns_none_for_missing() {
    let c = ctx();
    assert!(notes::get_note(&c.db, "nope").unwrap().is_none());
}

#[test]
fn delete_removes_row() {
    let mut c = ctx();
    let book_id = seed_book(&mut c);
    let (j, m) = doc("x");
    let n = notes::upsert_note(
        &c.db,
        NoteInput {
            id: None,
            book_id: book_id.clone(),
            content_json: j,
            content_md: m,
        },
    )
    .unwrap();
    notes::delete_note(&c.db, &n.id).unwrap();
    assert!(notes::get_note(&c.db, &n.id).unwrap().is_none());
    assert!(notes::delete_note(&c.db, "nope").is_err());
}

#[test]
fn export_markdown_concatenates_notes() {
    let mut c = ctx();
    let book_id = seed_book(&mut c);
    let (j1, _) = doc("a");
    let (j2, _) = doc("b");
    notes::upsert_note(
        &c.db,
        NoteInput {
            id: None,
            book_id: book_id.clone(),
            content_json: j1,
            content_md: "first note".into(),
        },
    )
    .unwrap();
    notes::upsert_note(
        &c.db,
        NoteInput {
            id: None,
            book_id: book_id.clone(),
            content_json: j2,
            content_md: "second note".into(),
        },
    )
    .unwrap();
    let md = notes::export_notes_markdown(&c.db, &book_id).unwrap();
    assert!(md.contains("first note"));
    assert!(md.contains("second note"));
    assert!(md.contains("---"));
}

#[test]
fn export_markdown_empty_for_no_notes() {
    let mut c = ctx();
    let book_id = seed_book(&mut c);
    let md = notes::export_notes_markdown(&c.db, &book_id).unwrap();
    assert_eq!(md, "");
}

#[test]
fn import_markdown_creates_single_note() {
    let mut c = ctx();
    let book_id = seed_book(&mut c);
    let created = notes::import_notes_markdown(
        &c.db,
        &book_id,
        "# Imported\n\nSome body text.",
    )
    .unwrap();
    assert_eq!(created.len(), 1);
    assert!(created[0].content_md.contains("Imported"));
    let all = notes::list_notes(&c.db, &book_id).unwrap();
    assert_eq!(all.len(), 1);
}

#[test]
fn import_markdown_rejects_unknown_book() {
    let c = ctx();
    assert!(notes::import_notes_markdown(&c.db, "nope", "x").is_err());
}

#[test]
fn upsert_rejects_unknown_book() {
    let c = ctx();
    let (j, m) = doc("x");
    let res = notes::upsert_note(
        &c.db,
        NoteInput {
            id: None,
            book_id: "nope".into(),
            content_json: j,
            content_md: m,
        },
    );
    assert!(res.is_err());
}
