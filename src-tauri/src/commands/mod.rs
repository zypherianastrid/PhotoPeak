pub mod imaging;
pub mod library;

use serde::Serialize;
use tauri::{AppHandle, Manager, State};

use crate::{error::AppResult, state::AppState};

#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct AppInfo {
    pub name: String,
    pub version: String,
    pub platform: String,
    pub arch: String,
}

/// Returns application metadata and runtime target information.
#[tauri::command]
pub async fn get_app_info() -> AppResult<AppInfo> {
    Ok(AppInfo {
        name: "PhotoPeak".to_string(),
        version: env!("CARGO_PKG_VERSION").to_string(),
        platform: std::env::consts::OS.to_string(),
        arch: std::env::consts::ARCH.to_string(),
    })
}

/// Returns CLI arguments passed at startup or via single-instance activation.
#[tauri::command]
pub async fn get_launch_args(state: State<'_, AppState>) -> AppResult<Vec<String>> {
    let args = state.launch_args.read().await;
    Ok(args.clone())
}

/// Reads the live Windows DWM accent color (tracks dynamic wallpaper colorization).
#[tauri::command]
pub async fn get_windows_accent_color() -> AppResult<Option<String>> {
    Ok(crate::theme::read_windows_accent_color())
}

/// Reveals the main window once the frontend has painted its first complete UI frame.
#[tauri::command]
pub async fn reveal_main_window(app: AppHandle) -> AppResult<()> {
    if let Some(win) = app.get_webview_window("main") {
        let _ = win.show();
        let _ = win.set_focus();
    }
    Ok(())
}
