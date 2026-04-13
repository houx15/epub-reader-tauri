pub mod commands;
pub mod db;
pub mod error;
pub mod parsers;
pub mod state;

use crate::commands::{highlights as hl_cmd, notes as nt_cmd};
use crate::db::models::{
    Book, BookSummary, Highlight, HighlightPatch, NewHighlight, Note, NoteInput, OpenedBook,
    ReadingPosition,
};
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

#[tauri::command]
fn list_highlights(state: State<'_, AppState>, book_id: String) -> AppResult<Vec<Highlight>> {
    let db = lock_db(&state)?;
    hl_cmd::list_highlights(&db, &book_id)
}

#[tauri::command]
fn create_highlight(state: State<'_, AppState>, input: NewHighlight) -> AppResult<Highlight> {
    let db = lock_db(&state)?;
    hl_cmd::create_highlight(&db, input)
}

#[tauri::command]
fn update_highlight(
    state: State<'_, AppState>,
    id: String,
    patch: HighlightPatch,
) -> AppResult<Highlight> {
    let db = lock_db(&state)?;
    hl_cmd::update_highlight(&db, &id, patch)
}

#[tauri::command]
fn delete_highlight(state: State<'_, AppState>, id: String) -> AppResult<()> {
    let db = lock_db(&state)?;
    hl_cmd::delete_highlight(&db, &id)
}

#[tauri::command]
fn list_notes(state: State<'_, AppState>, book_id: String) -> AppResult<Vec<Note>> {
    let db = lock_db(&state)?;
    nt_cmd::list_notes(&db, &book_id)
}

#[tauri::command]
fn get_note(state: State<'_, AppState>, id: String) -> AppResult<Option<Note>> {
    let db = lock_db(&state)?;
    nt_cmd::get_note(&db, &id)
}

#[tauri::command]
fn upsert_note(state: State<'_, AppState>, input: NoteInput) -> AppResult<Note> {
    let db = lock_db(&state)?;
    nt_cmd::upsert_note(&db, input)
}

#[tauri::command]
fn delete_note(state: State<'_, AppState>, id: String) -> AppResult<()> {
    let db = lock_db(&state)?;
    nt_cmd::delete_note(&db, &id)
}

#[tauri::command]
fn export_notes_markdown(state: State<'_, AppState>, book_id: String) -> AppResult<String> {
    let db = lock_db(&state)?;
    nt_cmd::export_notes_markdown(&db, &book_id)
}

#[tauri::command]
fn import_notes_markdown(
    state: State<'_, AppState>,
    book_id: String,
    md: String,
) -> AppResult<Vec<Note>> {
    let db = lock_db(&state)?;
    nt_cmd::import_notes_markdown(&db, &book_id, &md)
}

#[tauri::command]
fn cmd_get_settings(
    state: State<'_, AppState>,
    book_id: Option<String>,
) -> Result<crate::db::settings::Settings, AppError> {
    let db = lock_db(&state)?;
    crate::commands::settings::get_settings(&db, book_id.as_deref())
}

#[tauri::command]
fn cmd_set_setting(
    state: State<'_, AppState>,
    book_id: Option<String>,
    key: String,
    value: String,
) -> Result<(), AppError> {
    let db = lock_db(&state)?;
    crate::commands::settings::set_setting(&db, book_id.as_deref(), &key, &value)
}

#[tauri::command]
fn cmd_get_reading_stats(
    state: State<'_, AppState>,
    today: String,
) -> Result<crate::db::models::ReadingStats, AppError> {
    let db = lock_db(&state)?;
    crate::commands::stats::get_reading_stats(&db, &today)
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
            list_highlights,
            create_highlight,
            update_highlight,
            delete_highlight,
            list_notes,
            get_note,
            upsert_note,
            delete_note,
            export_notes_markdown,
            import_notes_markdown,
            cmd_get_settings,
            cmd_set_setting,
            cmd_get_reading_stats,
        ])
        .run(tauri::generate_context!())
        .expect("error while running tauri application");
}
