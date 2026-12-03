use std::collections::HashMap;
use std::io::Cursor;
use std::sync::atomic::{AtomicBool, AtomicU64, Ordering};
use std::sync::{Mutex, mpsc};
use std::time::Duration;

use base64::{Engine as _, engine::general_purpose::STANDARD};
use image::ImageFormat;
use serde::Serialize;
use tauri::{
    AppHandle, Emitter, Manager, PhysicalPosition, PhysicalSize, State, WebviewUrl, WebviewWindow,
    WebviewWindowBuilder,
    window::Color,
};
use tauri_plugin_global_shortcut::{GlobalShortcutExt, ShortcutState};

const MAX_MONITORS: usize = 8;
const RESERVED: &[&str] = &["Ctrl+K", "Ctrl+H", "Ctrl+L", "Ctrl+I"];

pub struct CaptureStore {
    frames: Mutex<HashMap<String, Frame>>,
    shortcut: Mutex<String>,
    busy: AtomicBool,
    /// Bumped to drop an in-flight grab when the user cancels or starts again.
    generation: AtomicU64,
}

struct Frame {
    png: Vec<u8>,
    width: u32,
    height: u32,
}

struct Shot {
    label: String,
    png: Vec<u8>,
    width: u32,
    height: u32,
    x: i32,
    y: i32,
}

impl Default for CaptureStore {
    fn default() -> Self {
        Self {
            frames: Mutex::new(HashMap::new()),
            shortcut: Mutex::new(String::new()),
            busy: AtomicBool::new(false),
            generation: AtomicU64::new(0),
        }
    }
}

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct CaptureSnapshot {
    png_base64: String,
    width: u32,
    height: u32,
}

pub fn handle_shortcut(app: &AppHandle, state: ShortcutState) {
    if state != ShortcutState::Pressed {
        return;
    }
    let store = app.state::<CaptureStore>();
    if windows_open(app) || store.busy.load(Ordering::Acquire) {
        store.generation.fetch_add(1, Ordering::AcqRel);
        close_windows(app, true);
        return;
    }
    let app = app.clone();
    tauri::async_runtime::spawn(async move {
        if let Err(e) = run_capture(app.clone()).await {
            let _ = app.emit("capture-error", e);
        }
    });
}

#[tauri::command]
pub async fn start_capture(app: AppHandle) -> Result<(), String> {
    let had_overlay = windows_open(&app);
    app.state::<CaptureStore>()
        .generation
        .fetch_add(1, Ordering::AcqRel);
    close_windows(&app, false);
    for _ in 0..100 {
        if !app.state::<CaptureStore>().busy.load(Ordering::Acquire) {
            break;
        }
        std::thread::sleep(Duration::from_millis(20));
    }
    if app.state::<CaptureStore>().busy.load(Ordering::Acquire) {
        return Err("Đang chụp màn hình, thử lại.".into());
    }
    close_windows(&app, false);
    wait_closed(&app);
    if had_overlay {
        std::thread::sleep(Duration::from_millis(60));
    }
    run_capture(app).await
}

#[tauri::command]
pub fn end_capture(app: AppHandle) {
    app.state::<CaptureStore>()
        .generation
        .fetch_add(1, Ordering::AcqRel);
    close_windows(&app, true);
}

#[tauri::command]
pub fn capture_snapshot(
    window: WebviewWindow,
    store: State<'_, CaptureStore>,
) -> Result<CaptureSnapshot, String> {
    let frames = store.frames.lock().map_err(|e| e.to_string())?;
    let frame = frames
        .get(window.label())
        .ok_or_else(|| "Ảnh chụp không còn.".to_string())?;
    Ok(CaptureSnapshot {
        png_base64: STANDARD.encode(&frame.png),
        width: frame.width,
        height: frame.height,
    })
}

#[tauri::command]
pub fn bind_capture_shortcut(app: AppHandle, shortcut: String) -> Result<(), String> {
    let shortcut = canonical_shortcut(&shortcut)?;
    if RESERVED.iter().any(|r| *r == shortcut) {
        return Err("Phím này đang dùng trong app.".into());
    }
    let store = app.state::<CaptureStore>();
    let mut slot = store.shortcut.lock().map_err(|e| e.to_string())?;
    let previous = slot.clone();
    if shortcut == previous {
        return Ok(());
    }
    let gs = app.global_shortcut();
    if !previous.is_empty() {
        let _ = gs.unregister(previous.as_str());
    }
    if shortcut.is_empty() {
        *slot = String::new();
        return Ok(());
    }
    if let Err(e) = gs.register(shortcut.as_str()) {
        if !previous.is_empty() {
            let _ = gs.register(previous.as_str());
        }
        return Err(format!("Không gán được phím tắt: {e}"));
    }
    *slot = shortcut;
    Ok(())
}

async fn run_capture(app: AppHandle) -> Result<(), String> {
    let store = app.state::<CaptureStore>();
    if store.busy.swap(true, Ordering::AcqRel) {
        return Ok(());
    }
    let gen = store.generation.fetch_add(1, Ordering::AcqRel) + 1;
    let result = capture_and_open(&app, gen).await;
    store.busy.store(false, Ordering::Release);
    result
}

async fn capture_and_open(app: &AppHandle, gen: u64) -> Result<(), String> {
    let shots = tauri::async_runtime::spawn_blocking(grab_monitors)
        .await
        .map_err(|e| e.to_string())??;
    if app.state::<CaptureStore>().generation.load(Ordering::Acquire) != gen {
        return Ok(());
    }
    open_overlays(app, shots, gen)
}

fn grab_monitors() -> Result<Vec<Shot>, String> {
    let monitors = xcap::Monitor::all().map_err(|e| format!("Không chụp được màn hình: {e}"))?;
    if monitors.is_empty() {
        return Err("Không thấy màn hình nào.".into());
    }
    let dir = std::env::temp_dir().join("hanyudict-capture");
    let _ = std::fs::create_dir_all(&dir);
    let mut shots = Vec::new();
    for (i, monitor) in monitors.into_iter().take(MAX_MONITORS).enumerate() {
        let x = monitor.x().map_err(|e| e.to_string())?;
        let y = monitor.y().map_err(|e| e.to_string())?;
        let image = monitor
            .capture_image()
            .map_err(|e| format!("Không chụp được màn hình: {e}"))?;
        let width = image.width();
        let height = image.height();
        let mut cursor = Cursor::new(Vec::new());
        image
            .write_to(&mut cursor, ImageFormat::Png)
            .map_err(|e| format!("Không lưu được ảnh chụp: {e}"))?;
        let png = cursor.into_inner();
        let label = format!("capture-{i}");
        let _ = std::fs::write(dir.join(format!("{label}.png")), &png);
        shots.push(Shot {
            label,
            png,
            width,
            height,
            x,
            y,
        });
    }
    Ok(shots)
}

fn open_overlays(app: &AppHandle, shots: Vec<Shot>, gen: u64) -> Result<(), String> {
    let app_main = app.clone();
    let (tx, rx) = mpsc::channel();
    app.run_on_main_thread(move || {
        let _ = tx.send(open_overlays_main(&app_main, shots, gen));
    })
    .map_err(|e| e.to_string())?;
    rx.recv().map_err(|e| e.to_string())?
}

fn open_overlays_main(app: &AppHandle, shots: Vec<Shot>, gen: u64) -> Result<(), String> {
    let store = app.state::<CaptureStore>();
    if store.generation.load(Ordering::Acquire) != gen {
        return Ok(());
    }
    {
        let mut frames = store.frames.lock().map_err(|e| e.to_string())?;
        frames.clear();
        for shot in &shots {
            frames.insert(
                shot.label.clone(),
                Frame {
                    png: shot.png.clone(),
                    width: shot.width,
                    height: shot.height,
                },
            );
        }
    }

    let focus = focus_label(&shots);
    for shot in &shots {
        let win = WebviewWindowBuilder::new(app, &shot.label, WebviewUrl::App("index.html".into()))
            .title("Chụp màn hình")
            .decorations(false)
            .always_on_top(true)
            .skip_taskbar(true)
            .resizable(false)
            .maximizable(false)
            .minimizable(false)
            .shadow(false)
            .focused(false)
            .visible(false)
            .background_color(Color(17, 17, 17, 255))
            .inner_size(shot.width as f64, shot.height as f64)
            .build()
            .map_err(|e| format!("Không mở được lớp chụp: {e}"))?;
        win.set_position(PhysicalPosition::new(shot.x, shot.y))
            .map_err(|e| e.to_string())?;
        win.set_size(PhysicalSize::new(shot.width, shot.height))
            .map_err(|e| e.to_string())?;
        let _ = win.set_zoom(1.0);
        win.show().map_err(|e| e.to_string())?;
    }
    if let Some(win) = app.get_webview_window(&focus) {
        let _ = win.set_focus();
    }
    Ok(())
}

fn focus_label(shots: &[Shot]) -> String {
    let fallback = shots.first().map(|s| s.label.clone()).unwrap_or_default();
    let Some((cx, cy)) = cursor_pos() else {
        return fallback;
    };
    shots
        .iter()
        .find(|s| {
            cx >= s.x && cy >= s.y && cx < s.x + s.width as i32 && cy < s.y + s.height as i32
        })
        .map(|s| s.label.clone())
        .unwrap_or(fallback)
}

fn windows_open(app: &AppHandle) -> bool {
    app.webview_windows()
        .keys()
        .any(|label| label.starts_with("capture-"))
}

fn close_windows(app: &AppHandle, focus_main: bool) {
    let labels: Vec<String> = app
        .webview_windows()
        .keys()
        .filter(|label| label.starts_with("capture-"))
        .cloned()
        .collect();
    for label in labels {
        if let Some(win) = app.get_webview_window(&label) {
            let _ = win.close();
        }
    }
    if let Some(store) = app.try_state::<CaptureStore>() {
        if let Ok(mut frames) = store.frames.lock() {
            frames.clear();
        }
    }
    if focus_main {
        if let Some(main) = app.get_webview_window("main") {
            let _ = main.unminimize();
            let _ = main.show();
            let _ = main.set_focus();
        }
    }
}

fn wait_closed(app: &AppHandle) {
    for _ in 0..20 {
        if !windows_open(app) {
            return;
        }
        std::thread::sleep(Duration::from_millis(15));
    }
}

fn canonical_shortcut(input: &str) -> Result<String, String> {
    let trimmed = input.trim();
    if trimmed.is_empty() {
        return Ok(String::new());
    }
    let mut ctrl = false;
    let mut alt = false;
    let mut shift = false;
    let mut super_key = false;
    let mut key: Option<String> = None;
    for token in trimmed.split('+') {
        let token = token.trim();
        if token.is_empty() {
            return Err("Tổ hợp phím không hợp lệ.".into());
        }
        match token.to_ascii_lowercase().as_str() {
            "ctrl" | "control" | "commandorcontrol" => ctrl = true,
            "alt" | "option" => alt = true,
            "shift" => shift = true,
            "super" | "meta" | "win" | "cmd" | "command" => super_key = true,
            other => {
                if key.is_some() {
                    return Err("Tổ hợp phím không hợp lệ.".into());
                }
                key = Some(other.to_ascii_uppercase());
            }
        }
    }
    let Some(key) = key else {
        return Err("Phím tắt cần có Ctrl, Alt hoặc Shift.".into());
    };
    if !(ctrl || alt || shift || super_key) {
        return Err("Phím tắt cần có Ctrl, Alt hoặc Shift.".into());
    }
    let mut parts = Vec::new();
    if ctrl {
        parts.push("Ctrl");
    }
    if alt {
        parts.push("Alt");
    }
    if shift {
        parts.push("Shift");
    }
    if super_key {
        parts.push("Super");
    }
    parts.push(key.as_str());
    Ok(parts.join("+"))
}

#[cfg(windows)]
fn cursor_pos() -> Option<(i32, i32)> {
    #[repr(C)]
    struct Point {
        x: i32,
        y: i32,
    }
    #[link(name = "user32")]
    unsafe extern "system" {
        fn GetCursorPos(point: *mut Point) -> i32;
    }
    let mut point = Point { x: 0, y: 0 };
    unsafe {
        if GetCursorPos(&mut point) != 0 {
            Some((point.x, point.y))
        } else {
            None
        }
    }
}

#[cfg(not(windows))]
fn cursor_pos() -> Option<(i32, i32)> {
    None
}
