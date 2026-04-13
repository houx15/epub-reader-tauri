pub mod commands;
pub mod db;
pub mod error;
pub mod parsers;
pub mod state;

use crate::db::models::{Book, BookSummary, OpenedBook, ReadingPosition};
use crate::error::{AppError, AppResult};
use crate::state::AppState;
use tauri::{Manager, State};
use tauri_plugin_dialog::DialogExt;

fn lock_db<'a>(
    state: &'a State<'_, AppState>,
) -> AppResult<std::sync::MutexGuard<'a, crate::db::Db>> {
    state
        .db
        .lock()
        .map_err(|_| AppError::Db("mutex".into()))
}

#[tauri::command]
fn list_recent_books(
    state: State<'_, AppState>,
    limit: u32,
) -> AppResult<Vec<BookSummary>> {
    let db = lock_db(&state)?;
    commands::library::list_recent_books(&db, limit)
}

#[tauri::command]
fn import_book(state: State<'_, AppState>, path: String) -> AppResult<Book> {
    let mut db = lock_db(&state)?;
    commands::library::import_book(&mut db, &state.data_dir, std::path::Path::new(&path))
}

#[tauri::command]
fn open_book(state: State<'_, AppState>, id: String) -> AppResult<OpenedBook> {
    let db = lock_db(&state)?;
    commands::library::open_book(&db, &id)
}

#[tauri::command]
fn delete_book(state: State<'_, AppState>, id: String) -> AppResult<()> {
    let db = lock_db(&state)?;
    commands::library::delete_book(&db, &id)
}

#[tauri::command]
fn rescan_book(state: State<'_, AppState>, id: String) -> AppResult<Book> {
    let mut db = lock_db(&state)?;
    commands::library::rescan_book(&mut db, &state.data_dir, &id)
}

#[tauri::command]
fn get_position(
    state: State<'_, AppState>,
    book_id: String,
) -> AppResult<Option<ReadingPosition>> {
    let db = lock_db(&state)?;
    commands::reading::get_position(&db, &book_id)
}

#[tauri::command]
fn save_position(
    state: State<'_, AppState>,
    book_id: String,
    location: String,
    progress: f32,
) -> AppResult<()> {
    let db = lock_db(&state)?;
    commands::reading::save_position(&db, &book_id, &location, progress)
}

#[tauri::command]
fn log_reading_time(
    state: State<'_, AppState>,
    book_id: String,
    seconds: u32,
) -> AppResult<()> {
    let db = lock_db(&state)?;
    commands::reading::log_reading_time(&db, &book_id, seconds)
}

#[tauri::command]
fn read_book_bytes(state: State<'_, AppState>, id: String) -> AppResult<Vec<u8>> {
    let db = lock_db(&state)?;
    commands::files::read_book_bytes(&db, &id)
}

#[tauri::command]
async fn pick_book_file(app: tauri::AppHandle) -> AppResult<Option<String>> {
    let (tx, rx) = tokio::sync::oneshot::channel();
    app.dialog()
        .file()
        .add_filter("Books", &["epub", "pdf", "txt"])
        .pick_file(move |file_path| {
            let _ = tx.send(file_path);
        });
    let picked = rx
        .await
        .map_err(|e| AppError::Io(format!("dialog channel closed: {e}")))?;
    match picked {
        Some(fp) => {
            let path = fp
                .into_path()
                .map_err(|e| AppError::Io(format!("file path: {e}")))?;
            Ok(Some(path.to_string_lossy().to_string()))
        }
        None => Ok(None),
    }
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .plugin(tauri_plugin_opener::init())
        .plugin(tauri_plugin_dialog::init())
        .setup(|app| {
            let data_dir = app
                .path()
                .app_data_dir()
                .map_err(|e| format!("app_data_dir: {e}"))?;
            let state = AppState::init(data_dir)
                .map_err(|e| format!("AppState::init: {e:?}"))?;
            app.manage(state);
            Ok(())
        })
        .invoke_handler(tauri::generate_handler![
            list_recent_books,
            import_book,
            open_book,
            delete_book,
            rescan_book,
            get_position,
            save_position,
            log_reading_time,
            read_book_bytes,
            pick_book_file,
        ])
        .run(tauri::generate_context!())
        .expect("error while running tauri application");
}
