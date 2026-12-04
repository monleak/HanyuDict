use std::collections::HashMap;
use std::io::Cursor;
use std::sync::atomic::{AtomicBool, AtomicU64, Ordering};
use std::sync::{mpsc, Mutex};
use std::time::Duration;

use base64::{engine::general_purpose::STANDARD, Engine as _};
use image::codecs::png::{CompressionType, FilterType, PngEncoder};
use image::{ExtendedColorType, ImageEncoder};
use serde::Serialize;
use tauri::{
    window::Color, AppHandle, CursorIcon, Emitter, Manager, PhysicalPosition, PhysicalSize, State,
    WebviewUrl, WebviewWindow, WebviewWindowBuilder,
};
use tauri_plugin_global_shortcut::{GlobalShortcutExt, ShortcutState};

const MAX_MONITORS: usize = 8;
const RESERVED: &[&str] = &["Ctrl+K", "Ctrl+H", "Ctrl+L", "Ctrl+I"];
/// Set while we intentionally close overlay windows, so Alt+F4 can still cancel
/// without the close handler blocking a real rebuild.
static ALLOW_CLOSE: AtomicBool = AtomicBool::new(false);

pub struct CaptureStore {
    frames: Mutex<HashMap<String, Frame>>,
    shortcut: Mutex<String>,
    busy: AtomicBool,
    /// Bumped to drop an in-flight grab when the user cancels or starts again.
    generation: AtomicU64,
    /// Generation whose frames are safe to show. Mismatch means the grab was cancelled.
    published: AtomicU64,
    focus: Mutex<String>,
    placed: Mutex<Vec<Placement>>,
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
    scale: f64,
}

#[derive(Clone)]
struct Placement {
    label: String,
    x: i32,
    y: i32,
    width: u32,
    height: u32,
}

impl Default for CaptureStore {
    fn default() -> Self {
        Self {
            frames: Mutex::new(HashMap::new()),
            shortcut: Mutex::new(String::new()),
            busy: AtomicBool::new(false),
            generation: AtomicU64::new(0),
            published: AtomicU64::new(0),
            focus: Mutex::new(String::new()),
            placed: Mutex::new(Vec::new()),
        }
    }
}

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct CaptureSnapshot {
    png_base64: String,
    width: u32,
    height: u32,
    token: u64,
}

pub fn handle_shortcut(app: &AppHandle, state: ShortcutState) {
    if state != ShortcutState::Pressed {
        return;
    }
    let store = app.state::<CaptureStore>();
    if overlay_visible(app) || store.busy.load(Ordering::Acquire) {
        store.generation.fetch_add(1, Ordering::AcqRel);
        dismiss(app, true);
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
    app.state::<CaptureStore>()
        .generation
        .fetch_add(1, Ordering::AcqRel);
    // Close the previous overlay. Hiding it and showing it again leaves WebView2
    // painted as the gray window background and ignoring the mouse.
    dismiss(&app, false);
    for _ in 0..100 {
        if !app.state::<CaptureStore>().busy.load(Ordering::Acquire) {
            break;
        }
        std::thread::sleep(Duration::from_millis(20));
    }
    if app.state::<CaptureStore>().busy.load(Ordering::Acquire) {
        return Err("Đang chụp màn hình, thử lại.".into());
    }
    wait_destroyed(&app);
    run_capture(app).await
}

#[tauri::command]
pub fn end_capture(app: AppHandle) {
    app.state::<CaptureStore>()
        .generation
        .fetch_add(1, Ordering::AcqRel);
    dismiss(&app, true);
}

#[tauri::command]
pub fn capture_snapshot(
    window: WebviewWindow,
    store: State<'_, CaptureStore>,
) -> Result<CaptureSnapshot, String> {
    let token = store.published.load(Ordering::Acquire);
    if token == 0 || store.generation.load(Ordering::Acquire) != token {
        return Err("Ảnh chụp không còn.".into());
    }
    let frames = store.frames.lock().map_err(|e| e.to_string())?;
    let frame = frames
        .get(window.label())
        .ok_or_else(|| "Ảnh chụp không còn.".to_string())?;
    Ok(CaptureSnapshot {
        png_base64: STANDARD.encode(&frame.png),
        width: frame.width,
        height: frame.height,
        token,
    })
}

/// The page calls this after the snapshot is decoded. Showing is no longer deferred
/// entirely to here: a window created hidden and shown only after load never
/// receives mouse or keys on Windows, so the user is left on the gray background.
#[tauri::command]
pub fn capture_overlay_ready(
    app: AppHandle,
    window: WebviewWindow,
    token: u64,
) -> Result<(), String> {
    let label = window.label().to_string();
    app.clone()
        .run_on_main_thread(move || {
            let store = app.state::<CaptureStore>();
            if token == 0
                || store.generation.load(Ordering::Acquire) != token
                || store.published.load(Ordering::Acquire) != token
            {
                return;
            }
            let focus = store
                .focus
                .lock()
                .map(|slot| slot.clone())
                .unwrap_or_default();
            let placement = store
                .placed
                .lock()
                .ok()
                .and_then(|placed| placed.iter().find(|p| p.label == label).cloned());
            let Some(placement) = placement else {
                return;
            };
            let Some(win) = app.get_webview_window(&label) else {
                return;
            };
            reveal_window(&app, &win, &placement, win.label() == focus);
        })
        .map_err(|e| e.to_string())?;
    Ok(())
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
    if app
        .state::<CaptureStore>()
        .generation
        .load(Ordering::Acquire)
        != gen
    {
        return Ok(());
    }
    if !capture_labels(app).is_empty() {
        destroy_overlays(app);
        wait_destroyed(app);
        if app
            .state::<CaptureStore>()
            .generation
            .load(Ordering::Acquire)
            != gen
        {
            return Ok(());
        }
    }
    open_overlays(app, shots, gen)
}

fn grab_monitors() -> Result<Vec<Shot>, String> {
    let monitors = xcap::Monitor::all().map_err(|e| format!("Không chụp được màn hình: {e}"))?;
    if monitors.is_empty() {
        return Err("Không thấy màn hình nào.".into());
    }
    let mut shots = Vec::new();
    for (i, monitor) in monitors.into_iter().take(MAX_MONITORS).enumerate() {
        let x = monitor.x().map_err(|e| e.to_string())?;
        let y = monitor.y().map_err(|e| e.to_string())?;
        let scale = monitor.scale_factor().unwrap_or(1.0);
        let scale = f64::from(scale);
        let scale = if scale.is_finite() && scale > 0.0 {
            scale
        } else {
            1.0
        };
        let image = monitor
            .capture_image()
            .map_err(|e| format!("Không chụp được màn hình: {e}"))?;
        let width = image.width();
        let height = image.height();
        let mut buf = Cursor::new(Vec::new());
        // Sub + fast deflate: adaptive filtering a full desktop is what made the grab hitch.
        PngEncoder::new_with_quality(&mut buf, CompressionType::Fast, FilterType::Sub)
            .write_image(image.as_raw(), width, height, ExtendedColorType::Rgba8)
            .map_err(|e| format!("Không lưu được ảnh chụp: {e}"))?;
        shots.push(Shot {
            label: format!("capture-{i}"),
            png: buf.into_inner(),
            width,
            height,
            x,
            y,
            scale,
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
        if store.generation.load(Ordering::Acquire) != gen {
            return Ok(());
        }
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
        store.published.store(gen, Ordering::Release);
    }
    let focus = focus_label(&shots);
    if let Ok(mut slot) = store.focus.lock() {
        *slot = focus.clone();
    }

    let mut placed = Vec::with_capacity(shots.len());
    for shot in &shots {
        if app.get_webview_window(&shot.label).is_some() {
            return Err("Lớp chụp trước chưa đóng.".into());
        }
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
            .inner_size(
                shot.width as f64 / shot.scale,
                shot.height as f64 / shot.scale,
            )
            .position(shot.x as f64 / shot.scale, shot.y as f64 / shot.scale)
            .build()
            .map_err(|e| format!("Không mở được lớp chụp: {e}"))?;
        let placement = Placement {
            label: shot.label.clone(),
            x: shot.x,
            y: shot.y,
            width: shot.width,
            height: shot.height,
        };
        let _ = win.set_zoom(1.0);
        let app_close = app.clone();
        win.on_window_event(move |event| match event {
            tauri::WindowEvent::CloseRequested { api, .. } => {
                if ALLOW_CLOSE.load(Ordering::Acquire) {
                    return;
                }
                api.prevent_close();
                cancel_overlay(&app_close);
            }
            tauri::WindowEvent::Destroyed => {
                let left = app_close
                    .webview_windows()
                    .keys()
                    .any(|label| label.starts_with("capture-"));
                if !left {
                    ALLOW_CLOSE.store(false, Ordering::Release);
                }
            }
            _ => {}
        });
        placed.push(placement.clone());
        if let Ok(mut slot) = store.placed.lock() {
            *slot = placed.clone();
        }
        // Show now, while the webview is being created. Showing only after the
        // snapshot loads leaves a gray window that never receives input.
        reveal_window(app, &win, &placement, shot.label == focus);
    }
    Ok(())
}

fn reveal_window(app: &AppHandle, win: &WebviewWindow, placement: &Placement, focus: bool) {
    let already = win.is_visible().unwrap_or(false);
    if !already {
        place_window(win, placement);
        let _ = win.show();
        nudge_webview(win, placement);
        let win_later = win.clone();
        let placement_later = placement.clone();
        let _ = app.run_on_main_thread(move || {
            if win_later.is_visible().unwrap_or(false) {
                nudge_webview(&win_later, &placement_later);
            }
        });
        let _ = win.set_ignore_cursor_events(false);
        let _ = win.set_cursor_visible(true);
        let _ = win.set_cursor_icon(CursorIcon::Crosshair);
        if focus {
            let _ = win.set_focus();
            arm_crosshair();
        }
    }
    install_esc_hook(app);
}

fn nudge_webview(win: &WebviewWindow, placement: &Placement) {
    let _ = win.set_size(PhysicalSize::new(
        placement.width.saturating_add(1),
        placement.height,
    ));
    place_window(win, placement);
}

fn place_window(win: &WebviewWindow, placement: &Placement) {
    let _ = win.set_position(PhysicalPosition::new(placement.x, placement.y));
    let _ = win.set_size(PhysicalSize::new(placement.width, placement.height));
}

fn focus_label(shots: &[Shot]) -> String {
    let fallback = shots.first().map(|s| s.label.clone()).unwrap_or_default();
    let Some((cx, cy)) = cursor_pos() else {
        return fallback;
    };
    shots
        .iter()
        .find(|s| cx >= s.x && cy >= s.y && cx < s.x + s.width as i32 && cy < s.y + s.height as i32)
        .map(|s| s.label.clone())
        .unwrap_or(fallback)
}

fn capture_labels(app: &AppHandle) -> Vec<String> {
    let mut labels: Vec<String> = app
        .webview_windows()
        .keys()
        .filter(|label| label.starts_with("capture-"))
        .cloned()
        .collect();
    labels.sort();
    labels
}

fn overlay_visible(app: &AppHandle) -> bool {
    capture_labels(app).into_iter().any(|label| {
        app.get_webview_window(&label)
            .and_then(|win| win.is_visible().ok())
            .unwrap_or(false)
    })
}

/// Drop the hook and any capture window so closing the dictionary can exit the process.
pub fn shutdown(app: &AppHandle) {
    if let Some(store) = app.try_state::<CaptureStore>() {
        store.generation.fetch_add(1, Ordering::AcqRel);
    }
    dismiss(app, false);
}

fn cancel_overlay(app: &AppHandle) {
    if let Some(store) = app.try_state::<CaptureStore>() {
        store.generation.fetch_add(1, Ordering::AcqRel);
    }
    dismiss(app, true);
}

fn dismiss(app: &AppHandle, focus_main: bool) {
    uninstall_esc_hook();
    if let Some(store) = app.try_state::<CaptureStore>() {
        store.published.store(0, Ordering::Release);
        if let Ok(mut frames) = store.frames.lock() {
            frames.clear();
        }
        if let Ok(mut placed) = store.placed.lock() {
            placed.clear();
        }
    }
    let _ = app.emit("capture-clear", ());
    destroy_overlays(app);
    if focus_main {
        if let Some(main) = app.get_webview_window("main") {
            let _ = main.unminimize();
            let _ = main.show();
            let _ = main.set_focus();
        }
    }
}

fn destroy_overlays(app: &AppHandle) {
    ALLOW_CLOSE.store(true, Ordering::Release);
    for label in capture_labels(app) {
        if let Some(win) = app.get_webview_window(&label) {
            let _ = win.close();
        }
    }
}

fn wait_destroyed(app: &AppHandle) {
    for _ in 0..100 {
        if capture_labels(app).is_empty() {
            ALLOW_CLOSE.store(false, Ordering::Release);
            return;
        }
        std::thread::sleep(Duration::from_millis(20));
    }
    ALLOW_CLOSE.store(false, Ordering::Release);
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

/// Drop the mouse capture left by the Chụp click, then nudge the pointer so
/// Windows sends WM_SETCURSOR. Without that, the crosshair never appears.
#[cfg(windows)]
fn arm_crosshair() {
    const IDC_CROSS: isize = 32515;
    unsafe {
        ReleaseCapture();
        let cursor = LoadCursorW(std::ptr::null_mut(), IDC_CROSS as *const u16);
        if !cursor.is_null() {
            SetCursor(cursor);
        }
        let mut point = Point { x: 0, y: 0 };
        if GetCursorPos(&mut point) != 0 {
            SetCursorPos(point.x, point.y + 1);
            SetCursorPos(point.x, point.y);
        }
    }
}

#[cfg(not(windows))]
fn arm_crosshair() {}

#[cfg(windows)]
#[repr(C)]
struct Point {
    x: i32,
    y: i32,
}

#[cfg(windows)]
#[link(name = "user32")]
unsafe extern "system" {
    fn GetCursorPos(point: *mut Point) -> i32;
    fn SetCursorPos(x: i32, y: i32) -> i32;
    fn ReleaseCapture() -> i32;
    fn LoadCursorW(instance: *mut core::ffi::c_void, name: *const u16) -> *mut core::ffi::c_void;
    fn SetCursor(cursor: *mut core::ffi::c_void) -> *mut core::ffi::c_void;
    fn SetWindowsHookExW(
        id_hook: i32,
        lpfn: Option<unsafe extern "system" fn(i32, usize, isize) -> isize>,
        hmod: *mut core::ffi::c_void,
        thread_id: u32,
    ) -> *mut core::ffi::c_void;
    fn UnhookWindowsHookEx(hook: *mut core::ffi::c_void) -> i32;
    fn CallNextHookEx(
        hook: *mut core::ffi::c_void,
        code: i32,
        wparam: usize,
        lparam: isize,
    ) -> isize;
}

#[cfg(windows)]
struct EscHook {
    app: AppHandle,
    hook: isize,
}

#[cfg(windows)]
fn esc_slot() -> &'static Mutex<Option<EscHook>> {
    static SLOT: Mutex<Option<EscHook>> = Mutex::new(None);
    &SLOT
}

#[cfg(windows)]
static ESC_ONCE: AtomicBool = AtomicBool::new(false);

#[cfg(windows)]
fn install_esc_hook(app: &AppHandle) {
    ESC_ONCE.store(true, Ordering::Release);
    {
        let mut slot = esc_slot().lock().unwrap_or_else(|e| e.into_inner());
        if let Some(existing) = slot.as_mut() {
            existing.app = app.clone();
            if existing.hook != 0 {
                return;
            }
        } else {
            *slot = Some(EscHook {
                app: app.clone(),
                hook: 0,
            });
        }
    }
    let hook = unsafe { SetWindowsHookExW(13, Some(esc_hook_proc), std::ptr::null_mut(), 0) };
    let mut slot = esc_slot().lock().unwrap_or_else(|e| e.into_inner());
    if hook.is_null() {
        if slot.as_ref().is_some_and(|state| state.hook == 0) {
            *slot = None;
        }
        return;
    }
    if let Some(existing) = slot.as_mut() {
        if existing.hook == 0 {
            existing.app = app.clone();
            existing.hook = hook as isize;
            return;
        }
    }
    unsafe {
        UnhookWindowsHookEx(hook);
    }
}

#[cfg(windows)]
fn uninstall_esc_hook() {
    ESC_ONCE.store(false, Ordering::Release);
    let hook = esc_slot()
        .lock()
        .unwrap_or_else(|e| e.into_inner())
        .take()
        .map(|state| state.hook);
    if let Some(hook) = hook {
        if hook != 0 {
            unsafe {
                UnhookWindowsHookEx(hook as *mut core::ffi::c_void);
            }
        }
    }
}

#[cfg(windows)]
#[repr(C)]
struct KbdLl {
    vk_code: u32,
    scan_code: u32,
    flags: u32,
    time: u32,
    extra: usize,
}

#[cfg(windows)]
unsafe extern "system" fn esc_hook_proc(code: i32, wparam: usize, lparam: isize) -> isize {
    if code >= 0 && (wparam == 0x0100 || wparam == 0x0104) && lparam != 0 {
        let info = unsafe { &*(lparam as *const KbdLl) };
        if info.vk_code == 0x1B && ESC_ONCE.swap(false, Ordering::AcqRel) {
            let app = esc_slot()
                .lock()
                .unwrap_or_else(|e| e.into_inner())
                .as_ref()
                .map(|state| state.app.clone());
            if let Some(app) = app {
                let app_later = app.clone();
                let _ = app.run_on_main_thread(move || cancel_overlay(&app_later));
                return 1;
            }
        }
    }
    unsafe { CallNextHookEx(std::ptr::null_mut(), code, wparam, lparam) }
}

#[cfg(not(windows))]
fn install_esc_hook(_app: &AppHandle) {}

#[cfg(not(windows))]
fn uninstall_esc_hook() {}
