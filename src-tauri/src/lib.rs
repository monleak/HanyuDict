mod capture;
mod db;
mod packs;
mod translate;

use serde::Serialize;
use std::collections::HashMap;
use std::sync::Mutex;
use tauri::{AppHandle, Emitter, Manager, State};

use db::{Db, EntryDetail, HistoryItem, PackInfo, ReviewStats, SearchHit};
use packs::ImportReport;
use translate::TranslateResult;

pub struct AppState {
    db: Mutex<Option<Db>>,
}

fn with_db<T>(
    state: &State<AppState>,
    f: impl FnOnce(&Db) -> Result<T, String>,
) -> Result<T, String> {
    let guard = state.db.lock().map_err(|e| e.to_string())?;
    let db = guard
        .as_ref()
        .ok_or_else(|| "Đang tải từ điển, đợi giây lát…".to_string())?;
    f(db)
}

fn with_db_mut<T>(
    state: &State<AppState>,
    f: impl FnOnce(&mut Db) -> Result<T, String>,
) -> Result<T, String> {
    let mut guard = state.db.lock().map_err(|e| e.to_string())?;
    let db = guard
        .as_mut()
        .ok_or_else(|| "Đang tải từ điển, đợi giây lát…".to_string())?;
    f(db)
}

#[tauri::command]
async fn db_ready(state: State<'_, AppState>) -> Result<bool, String> {
    let guard = state.db.lock().map_err(|e| e.to_string())?;
    Ok(guard.is_some())
}

#[tauri::command]
async fn search_entries(
    state: State<'_, AppState>,
    query: String,
) -> Result<Vec<SearchHit>, String> {
    with_db(&state, |db| db.search(&query, 50))
}

#[tauri::command]
async fn get_entry(state: State<'_, AppState>, id: i64) -> Result<EntryDetail, String> {
    with_db(&state, |db| {
        let entry = db.get_entry(id)?;
        db.add_history(&entry.simplified, Some(id))?;
        Ok(entry)
    })
}

#[tauri::command]
async fn list_history(state: State<'_, AppState>) -> Result<Vec<HistoryItem>, String> {
    with_db(&state, |db| db.list_history())
}

#[tauri::command]
async fn clear_history(state: State<'_, AppState>) -> Result<(), String> {
    with_db(&state, |db| db.clear_history())
}

#[tauri::command]
async fn toggle_favorite(state: State<'_, AppState>, id: i64) -> Result<bool, String> {
    with_db(&state, |db| db.toggle_favorite(id))
}

#[tauri::command]
async fn list_favorites(state: State<'_, AppState>) -> Result<Vec<SearchHit>, String> {
    with_db(&state, |db| db.list_favorites())
}

#[tauri::command]
async fn list_review_queue(
    state: State<'_, AppState>,
    due_only: bool,
) -> Result<Vec<SearchHit>, String> {
    with_db(&state, |db| db.list_review_queue(due_only))
}

#[tauri::command]
async fn review_stats(state: State<'_, AppState>) -> Result<ReviewStats, String> {
    with_db(&state, |db| db.review_stats())
}

#[tauri::command]
async fn grade_review(state: State<'_, AppState>, id: i64, grade: i64) -> Result<(), String> {
    with_db(&state, |db| db.grade_review(id, grade))
}

#[tauri::command]
async fn list_packs(state: State<'_, AppState>) -> Result<Vec<PackInfo>, String> {
    with_db(&state, |db| db.list_packs())
}

#[tauri::command]
async fn import_pack(
    app: AppHandle,
    state: State<'_, AppState>,
    path: String,
) -> Result<ImportReport, String> {
    let src = std::path::PathBuf::from(&path);
    let packs_dir = db::packs_dir(&app)?;
    let dest = db::copy_into_packs(&packs_dir, &src)?;
    with_db_mut(&state, |db| packs::import_pack(db, &dest))
}

#[tauri::command]
async fn set_pack_enabled(
    state: State<'_, AppState>,
    id: String,
    enabled: bool,
) -> Result<(), String> {
    with_db(&state, |db| db.pipe_enabled(&id, enabled))
}

#[tauri::command]
async fn remove_pack(state: State<'_, AppState>, id: String) -> Result<(), String> {
    with_db(&state, |db| packs::remove_pack(db, &id))
}

#[tauri::command]
async fn export_pack(state: State<'_, AppState>, id: String, path: String) -> Result<(), String> {
    with_db(&state, |db| {
        packs::export_pack(db, &id, std::path::Path::new(&path))
    })
}

#[tauri::command]
async fn add_entry(
    state: State<'_, AppState>,
    entry: packs::NewEntry,
) -> Result<packs::AddEntryResult, String> {
    with_db_mut(&state, |db| packs::add_manual_entry(db, entry))
}

#[tauri::command]
async fn set_gloss_override(
    state: State<'_, AppState>,
    id: i64,
    senses: Vec<String>,
) -> Result<EntryDetail, String> {
    with_db(&state, |db| db.set_gloss_override(id, &senses))
}

#[tauri::command]
async fn clear_gloss_override(state: State<'_, AppState>, id: i64) -> Result<EntryDetail, String> {
    with_db(&state, |db| db.clear_gloss_override(id))
}

#[tauri::command]
fn save_pack_template(path: String, kind: String) -> Result<(), String> {
    packs::write_template(std::path::Path::new(&path), &kind)
}

#[tauri::command]
async fn translate_text(
    state: State<'_, AppState>,
    text: String,
    direction: String,
) -> Result<TranslateResult, String> {
    with_db(&state, |db| Ok(translate::translate(db, &text, &direction)))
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
async fn app_info(app: AppHandle, state: State<'_, AppState>) -> Result<AppInfo, String> {
    with_db(&state, |db| {
        Ok(AppInfo {
            core_version: db.core_version(),
            core_name: db.core_name(),
            entry_count: db.entry_count(),
            data_dir: db::data_dir(&app)?.to_string_lossy().to_string(),
        })
    })
}

#[tauri::command]
async fn get_settings(state: State<'_, AppState>) -> Result<HashMap<String, String>, String> {
    with_db(&state, |db| db.all_settings())
}

#[tauri::command]
async fn set_setting(state: State<'_, AppState>, key: String, value: String) -> Result<(), String> {
    with_db(&state, |db| db.set_setting(&key, &value))
}

#[tauri::command]
async fn scan_packs(
    app: AppHandle,
    state: State<'_, AppState>,
) -> Result<Vec<ImportReport>, String> {
    let dir = db::packs_dir(&app)?;
    with_db_mut(&state, |db| packs::scan_packs(db, &dir))
}

#[tauri::command]
fn open_data_dir(app: AppHandle) -> Result<(), String> {
    let dir = db::data_dir(&app)?;
    tauri_plugin_opener::OpenerExt::opener(&app)
        .open_path(dir.to_string_lossy().as_ref(), None::<&str>)
        .map_err(|e| e.to_string())
}

#[tauri::command]
async fn clear_favorites(state: State<'_, AppState>) -> Result<(), String> {
    with_db(&state, |db| db.clear_favorites())
}

trait PipeEnabled {
    fn pipe_enabled(&self, id: &str, enabled: bool) -> Result<(), String>;
}

impl PipeEnabled for Db {
    fn pipe_enabled(&self, id: &str, enabled: bool) -> Result<(), String> {
        packs::set_enabled(self, id, enabled)
    }
}

/// Use a WebView2 Fixed Runtime next to the exe so a copied folder runs
/// offline with no installer. No-op in `tauri dev` (folder is absent).
fn prepare_portable_webview2() {
    #[cfg(windows)]
    {
        use std::os::windows::process::CommandExt;
        const CREATE_NO_WINDOW: u32 = 0x0800_0000;

        if std::env::var_os("WEBVIEW2_BROWSER_EXECUTABLE_FOLDER").is_some() {
            return;
        }
        let Some(exe_dir) = std::env::current_exe()
            .ok()
            .and_then(|p| p.parent().map(|p| p.to_path_buf()))
        else {
            return;
        };

        let mut runtime = None;
        let named = exe_dir.join("WebView2Runtime");
        if named.join("msedgewebview2.exe").is_file() {
            runtime = Some(named);
        } else if let Ok(entries) = std::fs::read_dir(&exe_dir) {
            for e in entries.flatten() {
                let p = e.path();
                let name = e.file_name();
                let name = name.to_string_lossy();
                if p.is_dir() && name.contains("WebView2") && p.join("msedgewebview2.exe").is_file()
                {
                    runtime = Some(p);
                    break;
                }
            }
        }

        if let Some(dir) = runtime {
            for sid in ["*S-1-15-2-1:(OI)(CI)(RX)", "*S-1-15-2-2:(OI)(CI)(RX)"] {
                let _ = std::process::Command::new("icacls")
                    .arg(&dir)
                    .args(["/grant", sid])
                    .creation_flags(CREATE_NO_WINDOW)
                    .stdout(std::process::Stdio::null())
                    .stderr(std::process::Stdio::null())
                    .status();
            }
            // Called before any threads; required on rustc 1.87+ where set_var is unsafe.
            unsafe {
                std::env::set_var("WEBVIEW2_BROWSER_EXECUTABLE_FOLDER", &dir);
            }
        }
    }
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    prepare_portable_webview2();
    tauri::Builder::default()
        .plugin(tauri_plugin_opener::init())
        .plugin(tauri_plugin_dialog::init())
        .plugin(tauri_plugin_fs::init())
        .plugin(tauri_plugin_clipboard_manager::init())
        .setup(|app| {
            app.manage(AppState {
                db: Mutex::new(None),
            });
            app.manage(capture::CaptureStore::default());
            app.handle().plugin(
                tauri_plugin_global_shortcut::Builder::new()
                    .with_handler(|app, _shortcut, event| {
                        capture::handle_shortcut(app, event.state);
                    })
                    .build(),
            )?;
            let handle = app.handle().clone();
            std::thread::Builder::new()
                .name("open-db".into())
                .spawn(move || match db::open_db(&handle) {
                    Ok(db) => {
                        if let Ok(mut g) = handle.state::<AppState>().db.lock() {
                            *g = Some(db);
                        }
                        let _ = handle.emit("db-ready", ());
                    }
                    Err(e) => {
                        let _ = handle.emit("db-error", e);
                    }
                })
                .map_err(|e| -> Box<dyn std::error::Error> { e.to_string().into() })?;
            if let Some(main) = app.get_webview_window("main") {
                let handle = app.handle().clone();
                main.on_window_event(move |event| {
                    if let tauri::WindowEvent::CloseRequested { .. } = event {
                        capture::shutdown(&handle);
                    }
                });
            }
            Ok(())
        })
        .invoke_handler(tauri::generate_handler![
            db_ready,
            search_entries,
            get_entry,
            list_history,
            clear_history,
            toggle_favorite,
            list_favorites,
            list_review_queue,
            review_stats,
            grade_review,
            list_packs,
            import_pack,
            set_pack_enabled,
            remove_pack,
            export_pack,
            add_entry,
            set_gloss_override,
            clear_gloss_override,
            save_pack_template,
            translate_text,
            convert_script,
            data_dir,
            app_info,
            get_settings,
            set_setting,
            scan_packs,
            open_data_dir,
            clear_favorites,
            capture::start_capture,
            capture::end_capture,
            capture::capture_snapshot,
            capture::capture_overlay_ready,
            capture::bind_capture_shortcut
        ])
        .build(tauri::generate_context!())
        .expect("error while running HanyuDict")
        .run(|app, event| {
            if matches!(
                event,
                tauri::RunEvent::ExitRequested { .. } | tauri::RunEvent::Exit
            ) {
                capture::shutdown(app);
            }
        });
}
