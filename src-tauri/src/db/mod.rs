use crate::error::AppResult;
use rusqlite::Connection;
use std::path::Path;

pub mod models;
pub mod queries;
pub mod settings;

pub struct Db {
    conn: Connection,
}

const MIGRATIONS: &[(i64, &str)] = &[(1, include_str!("../../migrations/0001_initial.sql"))];

impl Db {
    pub fn open(path: &Path) -> AppResult<Self> {
        let conn = Connection::open(path)?;
        let db = Self { conn };
        db.init()?;
        db.run_migrations()?;
        Ok(db)
    }

    pub fn open_in_memory() -> AppResult<Self> {
        let conn = Connection::open_in_memory()?;
        let db = Self { conn };
        db.init()?;
        db.run_migrations()?;
        Ok(db)
    }

    fn init(&self) -> AppResult<()> {
        self.conn.execute_batch("PRAGMA foreign_keys = ON;")?;
        Ok(())
    }

    pub fn run_migrations(&self) -> AppResult<()> {
        let current: i64 = self
            .conn
            .query_row("SELECT COALESCE(MAX(version), 0) FROM schema_version", [], |r| r.get(0))
            .unwrap_or(0);
        for (version, sql) in MIGRATIONS {
            if *version > current {
                self.conn.execute_batch(sql)?;
            }
        }
        Ok(())
    }

    pub fn conn(&self) -> &Connection {
        &self.conn
    }

    pub fn conn_mut(&mut self) -> &mut Connection {
        &mut self.conn
    }
}
