#![allow(dead_code)]
use epub_reader_tauri::db::Db;
use std::path::PathBuf;
use tempfile::TempDir;

pub struct TestCtx {
    pub db: Db,
    pub data_dir: TempDir,
}

pub fn ctx() -> TestCtx {
    let data_dir = TempDir::new().unwrap();
    let db = Db::open_in_memory().unwrap();
    TestCtx { db, data_dir }
}

pub fn fixtures_dir() -> PathBuf {
    PathBuf::from(env!("CARGO_MANIFEST_DIR"))
        .join("..")
        .join("tests")
        .join("fixtures")
}
