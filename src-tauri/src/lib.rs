mod db;
mod packs;
mod translate;

use std::collections::HashMap;
use std::sync::Mutex;
use serde::Serialize;
use tauri::{AppHandle, Manager, State};

use db::{Db, EntryDetail, HistoryItem, PackInfo, SearchHit};
use packs::ImportReport;
use translate::TranslateResult;

pub struct AppState {
    db: Mutex<Db>,
}

fn db_lock<'a>(state: &'a State<AppState>) -> Result<std::sync::MutexGuard<'a, Db>, String> {
    state.db.lock().map_err(|e| e.to_string())
}

#[tauri::command]
fn search_entries(state: State<AppState>, query: String) -> Result<Vec<SearchHit>, String> {
    db_lock(&state)?.search(&query, 50)
}

#[tauri::command]
fn get_entry(state: State<AppState>, id: i64) -> Result<EntryDetail, String> {
    let db = db_lock(&state)?;
    let entry = db.get_entry(id)?;
    db.add_history(&entry.simplified, Some(id))?;
    Ok(entry)
}

#[tauri::command]
fn list_history(state: State<AppState>) -> Result<Vec<HistoryItem>, String> {
    db_lock(&state)?.list_history()
}

#[tauri::command]
fn clear_history(state: State<AppState>) -> Result<(), String> {
    db_lock(&state)?.clear_history()
}

#[tauri::command]
fn toggle_favorite(state: State<AppState>, id: i64) -> Result<bool, String> {
    db_lock(&state)?.toggle_favorite(id)
}

#[tauri::command]
fn list_favorites(state: State<AppState>) -> Result<Vec<SearchHit>, String> {
    db_lock(&state)?.list_favorites()
}

#[tauri::command]
fn list_packs(state: State<AppState>) -> Result<Vec<PackInfo>, String> {
    db_lock(&state)?.list_packs()
}

#[tauri::command]
fn import_pack(app: AppHandle, state: State<AppState>, path: String) -> Result<ImportReport, String> {
    let src = std::path::PathBuf::from(&path);
    let packs_dir = db::packs_dir(&app)?;
    let dest = db::copy_into_packs(&packs_dir, &src)?;
    let mut db = db_lock(&state)?;
    packs::import_pack(&mut db, &dest)
}

#[tauri::command]
fn set_pack_enabled(state: State<AppState>, id: String, enabled: bool) -> Result<(), String> {
    db_lock(&state)?.pipe_enabled(&id, enabled)
}

#[tauri::command]
fn remove_pack(state: State<AppState>, id: String) -> Result<(), String> {
    let db = db_lock(&state)?;
    packs::remove_pack(&db, &id)
}

#[tauri::command]
fn export_pack(state: State<AppState>, id: String, path: String) -> Result<(), String> {
    let db = db_lock(&state)?;
    packs::export_pack(&db, &id, std::path::Path::new(&path))
}

#[tauri::command]
fn translate_text(state: State<AppState>, text: String, direction: String) -> Result<TranslateResult, String> {
    let db = db_lock(&state)?;
    Ok(translate::translate(&db, &text, &direction))
}

#[tauri::command]
fn convert_script(text: String, to: String) -> String {
    translate::convert_script(&text, &to)
}

#[tauri::command]
fn data_dir(app: AppHandle) -> Result<String, String> {
    db::data_dir(&app).map(|p| p.to_string_lossy().to_string())
}

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
struct AppInfo {
    core_version: String,
    core_name: String,
    entry_count: i64,
    data_dir: String,
}

#[tauri::command]
fn app_info(app: AppHandle, state: State<AppState>) -> Result<AppInfo, String> {
    let db = db_lock(&state)?;
    Ok(AppInfo {
        core_version: db.core_version(),
        core_name: db.core_name(),
        entry_count: db.entry_count(),
        data_dir: db::data_dir(&app)?.to_string_lossy().to_string(),
    })
}

#[tauri::command]
fn get_settings(state: State<AppState>) -> Result<HashMap<String, String>, String> {
    db_lock(&state)?.all_settings()
}

#[tauri::command]
fn set_setting(state: State<AppState>, key: String, value: String) -> Result<(), String> {
    db_lock(&state)?.set_setting(&key, &value)
}

#[tauri::command]
fn scan_packs(app: AppHandle, state: State<AppState>) -> Result<Vec<ImportReport>, String> {
    let dir = db::packs_dir(&app)?;
    let mut db = db_lock(&state)?;
    packs::scan_packs(&mut db, &dir)
}

#[tauri::command]
fn open_data_dir(app: AppHandle) -> Result<(), String> {
    let dir = db::data_dir(&app)?;
    tauri_plugin_opener::OpenerExt::opener(&app)
        .open_path(dir.to_string_lossy().as_ref(), None::<&str>)
        .map_err(|e| e.to_string())
}

#[tauri::command]
fn clear_favorites(state: State<AppState>) -> Result<(), String> {
    db_lock(&state)?.clear_favorites()
}

trait PipeEnabled {
    fn pipe_enabled(&self, id: &str, enabled: bool) -> Result<(), String>;
}

impl PipeEnabled for Db {
    fn pipe_enabled(&self, id: &str, enabled: bool) -> Result<(), String> {
        packs::set_enabled(self, id, enabled)
    }
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .plugin(tauri_plugin_opener::init())
        .plugin(tauri_plugin_dialog::init())
        .plugin(tauri_plugin_fs::init())
        .setup(|app| {
            let db = db::open_db(app.handle()).map_err(|e| -> Box<dyn std::error::Error> { e.into() })?;
            app.manage(AppState {
                db: Mutex::new(db),
            });
            Ok(())
        })
        .invoke_handler(tauri::generate_handler![
            search_entries,
            get_entry,
            list_history,
            clear_history,
            toggle_favorite,
            list_favorites,
            list_packs,
            import_pack,
            set_pack_enabled,
            remove_pack,
            export_pack,
            translate_text,
            convert_script,
            data_dir,
            app_info,
            get_settings,
            set_setting,
            scan_packs,
            open_data_dir,
            clear_favorites
        ])
        .run(tauri::generate_context!())
        .expect("error while running HanyuDict");
}
