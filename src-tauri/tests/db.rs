use epub_reader_tauri::db::Db;

#[test]
fn opens_in_memory_and_runs_migrations() {
    let db = Db::open_in_memory().expect("open");
    let version: i64 = db
        .conn()
        .query_row("SELECT version FROM schema_version", [], |r| r.get(0))
        .expect("version");
    assert_eq!(version, 1);
}

#[test]
fn migrations_are_idempotent() {
    let db = Db::open_in_memory().expect("open");
    db.run_migrations().expect("re-run");
    let version: i64 = db
        .conn()
        .query_row("SELECT version FROM schema_version", [], |r| r.get(0))
        .unwrap();
    assert_eq!(version, 1);
}

#[test]
fn all_expected_tables_exist() {
    let db = Db::open_in_memory().unwrap();
    let tables: Vec<String> = db
        .conn()
        .prepare("SELECT name FROM sqlite_master WHERE type='table' ORDER BY name")
        .unwrap()
        .query_map([], |r| r.get::<_, String>(0))
        .unwrap()
        .collect::<Result<_, _>>()
        .unwrap();
    for expected in [
        "books",
        "highlights",
        "notes",
        "reading_positions",
        "reading_sessions",
        "schema_version",
        "settings",
    ] {
        assert!(tables.contains(&expected.to_string()), "missing {expected}");
    }
}
