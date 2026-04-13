use crate::db::Db;
use crate::error::{AppError, AppResult};
use std::path::PathBuf;
use std::sync::Mutex;

pub struct AppState {
    pub db: Mutex<Db>,
    pub data_dir: PathBuf,
}

impl AppState {
    pub fn init(data_dir: PathBuf) -> AppResult<Self> {
        std::fs::create_dir_all(&data_dir)
            .map_err(|e| AppError::Io(format!("create data_dir: {e}")))?;
        let db_path = data_dir.join("library.db");
        let db = Db::open(&db_path)?;
        Ok(Self {
            db: Mutex::new(db),
            data_dir,
        })
    }
}
