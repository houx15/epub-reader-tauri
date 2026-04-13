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
