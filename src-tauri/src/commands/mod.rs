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
        name: "MediaPeak".to_string(),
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

#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct E2eConfig {
    pub enabled: bool,
    pub fixtures_dir: String,
    pub open_folder_path: String,
    pub save_file_path: String,
    pub batch_out_dir: String,
}

/// Returns true only when compiled in debug/e2e mode AND `APP_E2E=1` is set.
/// Production release builds compile this out completely so test hooks can never activate.
#[inline]
pub fn is_e2e_active() -> bool {
    #[cfg(any(debug_assertions, feature = "e2e"))]
    {
        std::env::var("APP_E2E").as_deref() == Ok("1")
    }
    #[cfg(not(any(debug_assertions, feature = "e2e")))]
    {
        false
    }
}

/// Returns E2E harness configuration for `APP_E2E=1` mode (always disabled in production builds).
#[tauri::command]
pub async fn get_e2e_config() -> AppResult<E2eConfig> {
    if !is_e2e_active() {
        return Ok(E2eConfig {
            enabled: false,
            fixtures_dir: String::new(),
            open_folder_path: String::new(),
            save_file_path: String::new(),
            batch_out_dir: String::new(),
        });
    }

    let cwd = std::env::current_dir().unwrap_or_else(|_| std::path::PathBuf::from("."));
    let root = if cwd.join("qa").exists() {
        cwd
    } else if cwd.parent().is_some_and(|p| p.join("qa").exists()) {
        cwd.parent().unwrap().to_path_buf()
    } else {
        cwd
    };
    let fixtures_dir = std::env::var("APP_E2E_FIXTURES_DIR")
        .map(std::path::PathBuf::from)
        .unwrap_or_else(|_| root.join("qa").join("fixtures"));
    let open_folder_path = std::env::var("APP_E2E_OPEN_FOLDER")
        .unwrap_or_else(|_| fixtures_dir.join("photos").to_string_lossy().to_string());
    let save_file_path = std::env::var("APP_E2E_SAVE_FILE")
        .unwrap_or_else(|_| fixtures_dir.join("out").join("saved.jpg").to_string_lossy().to_string());
    let batch_out_dir = std::env::var("APP_E2E_BATCH_OUT")
        .unwrap_or_else(|_| fixtures_dir.join("out").join("batch").to_string_lossy().to_string());

    Ok(E2eConfig {
        enabled: true,
        fixtures_dir: fixtures_dir.to_string_lossy().to_string(),
        open_folder_path,
        save_file_path,
        batch_out_dir,
    })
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
