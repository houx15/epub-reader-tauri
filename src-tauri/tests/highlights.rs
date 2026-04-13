mod common;

use common::{ctx, fixtures_dir};
use epub_reader_tauri::commands::{highlights, library};
use epub_reader_tauri::db::models::{HighlightPatch, NewHighlight, NoteIdUpdate};

fn seed_book(c: &mut common::TestCtx) -> String {
    let path = fixtures_dir().join("sample.txt");
    library::import_book(&mut c.db, c.data_dir.path(), &path)
        .unwrap()
        .id
}

#[test]
fn create_and_list_highlights() {
    let mut c = ctx();
    let book_id = seed_book(&mut c);
    let h = highlights::create_highlight(
        &c.db,
        NewHighlight {
            book_id: book_id.clone(),
            location: "loc1".into(),
            text: "hello".into(),
            color: "yellow".into(),
            note_id: None,
        },
    )
    .unwrap();
    assert_eq!(h.book_id, book_id);
    assert_eq!(h.text, "hello");
    assert_eq!(h.color, "yellow");
    assert!(h.note_id.is_none());

    let list = highlights::list_highlights(&c.db, &book_id).unwrap();
    assert_eq!(list.len(), 1);
    assert_eq!(list[0].id, h.id);
}

#[test]
fn create_rejects_empty_text_and_location() {
    let mut c = ctx();
    let book_id = seed_book(&mut c);
    let bad_text = highlights::create_highlight(
        &c.db,
        NewHighlight {
            book_id: book_id.clone(),
            location: "loc".into(),
            text: "".into(),
            color: "yellow".into(),
            note_id: None,
        },
    );
    assert!(bad_text.is_err());
    let bad_loc = highlights::create_highlight(
        &c.db,
        NewHighlight {
            book_id: book_id.clone(),
            location: "".into(),
            text: "text".into(),
            color: "yellow".into(),
            note_id: None,
        },
    );
    assert!(bad_loc.is_err());
}

#[test]
fn create_rejects_invalid_color() {
    let mut c = ctx();
    let book_id = seed_book(&mut c);
    let res = highlights::create_highlight(
        &c.db,
        NewHighlight {
            book_id,
            location: "loc".into(),
            text: "text".into(),
            color: "purple".into(),
            note_id: None,
        },
    );
    assert!(res.is_err());
}

#[test]
fn update_changes_color() {
    let mut c = ctx();
    let book_id = seed_book(&mut c);
    let h = highlights::create_highlight(
        &c.db,
        NewHighlight {
            book_id,
            location: "loc".into(),
            text: "text".into(),
            color: "yellow".into(),
            note_id: None,
        },
    )
    .unwrap();
    let patched = highlights::update_highlight(
        &c.db,
        &h.id,
        HighlightPatch {
            color: Some("blue".into()),
            note_id: None,
        },
    )
    .unwrap();
    assert_eq!(patched.color, "blue");
}

#[test]
fn update_can_set_and_clear_note_id() {
    let mut c = ctx();
    let book_id = seed_book(&mut c);
    let h = highlights::create_highlight(
        &c.db,
        NewHighlight {
            book_id: book_id.clone(),
            location: "loc".into(),
            text: "text".into(),
            color: "yellow".into(),
            note_id: None,
        },
    )
    .unwrap();
    // Seed a notes row so the FK constraint on highlights.note_id is satisfied.
    // Phase N will provide a proper notes::create_note helper.
    c.db.conn()
        .execute(
            "INSERT INTO notes (id, book_id, content_json, content_md, created_at, updated_at)
             VALUES ('note-x', ?1, '{}', '', 0, 0)",
            rusqlite::params![book_id],
        )
        .unwrap();
    let set = highlights::update_highlight(
        &c.db,
        &h.id,
        HighlightPatch {
            color: None,
            note_id: Some(NoteIdUpdate::Set("note-x".into())),
        },
    )
    .unwrap();
    assert_eq!(set.note_id.as_deref(), Some("note-x"));
    let cleared = highlights::update_highlight(
        &c.db,
        &h.id,
        HighlightPatch {
            color: None,
            note_id: Some(NoteIdUpdate::Clear),
        },
    )
    .unwrap();
    assert!(cleared.note_id.is_none());
}

#[test]
fn delete_removes_and_missing_errors() {
    let mut c = ctx();
    let book_id = seed_book(&mut c);
    let h = highlights::create_highlight(
        &c.db,
        NewHighlight {
            book_id: book_id.clone(),
            location: "loc".into(),
            text: "text".into(),
            color: "yellow".into(),
            note_id: None,
        },
    )
    .unwrap();
    highlights::delete_highlight(&c.db, &h.id).unwrap();
    assert_eq!(highlights::list_highlights(&c.db, &book_id).unwrap().len(), 0);
    assert!(highlights::delete_highlight(&c.db, "nope").is_err());
}

#[test]
fn create_with_note_id_links_to_note() {
    let mut c = ctx();
    let book_id = seed_book(&mut c);
    c.db.conn()
        .execute(
            "INSERT INTO notes (id, book_id, content_json, content_md, created_at, updated_at)
             VALUES ('n1', ?1, '{}', '', 0, 0)",
            rusqlite::params![book_id],
        )
        .unwrap();
    let h = highlights::create_highlight(
        &c.db,
        NewHighlight {
            book_id: book_id.clone(),
            location: "loc".into(),
            text: "t".into(),
            color: "yellow".into(),
            note_id: Some("n1".into()),
        },
    )
    .unwrap();
    assert_eq!(h.note_id.as_deref(), Some("n1"));
}

#[test]
fn create_rejects_unknown_book() {
    let c = ctx();
    let res = highlights::create_highlight(
        &c.db,
        NewHighlight {
            book_id: "nope".into(),
            location: "loc".into(),
            text: "text".into(),
            color: "yellow".into(),
            note_id: None,
        },
    );
    assert!(res.is_err());
}
