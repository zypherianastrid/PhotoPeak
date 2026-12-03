use tauri::{AppHandle, Emitter, State};

use crate::error::{AppError, AppResult};
use crate::imaging::params::{EditParams, ExportOptions, LightParams};
use crate::imaging::pipeline::{
    apply_edit_pipeline, batch_export_edited_sync, compute_auto_enhance,
    compute_auto_white_balance, export_image_with_options, read_sidecar, remove_sidecar,
    write_sidecar,
};
use crate::library::file_ops::{validate_safe_path, validate_writable_image_path};
use crate::library::thumbnail::{apply_exif_orientation, decode_image_flex};
use crate::state::AppState;

#[derive(Debug, serde::Serialize)]
#[serde(rename_all = "camelCase")]
pub struct AutoWhiteBalanceResult {
    pub temperature: f32,
    pub tint: f32,
}

#[tauri::command]
pub async fn auto_enhance_photo(
    photo_id: i64,
    state: State<'_, AppState>,
) -> AppResult<LightParams> {
    let db = state.db.clone();
    tokio::task::spawn_blocking(move || {
        let rec = db.get_photo_path_record(photo_id)?;
        let img = apply_exif_orientation(decode_image_flex(&rec.path)?, rec.orientation);
        Ok(compute_auto_enhance(&img))
    })
    .await
    .map_err(|e| AppError::Internal(format!("Task join error: {e}")))?
}

#[tauri::command]
pub async fn auto_white_balance_photo(
    photo_id: i64,
    state: State<'_, AppState>,
) -> AppResult<AutoWhiteBalanceResult> {
    let db = state.db.clone();
    tokio::task::spawn_blocking(move || {
        let rec = db.get_photo_path_record(photo_id)?;
        let img = apply_exif_orientation(decode_image_flex(&rec.path)?, rec.orientation);
        let (temperature, tint) = compute_auto_white_balance(&img);
        Ok(AutoWhiteBalanceResult { temperature, tint })
    })
    .await
    .map_err(|e| AppError::Internal(format!("Task join error: {e}")))?
}

#[tauri::command]
pub async fn render_edited_photo(
    photo_id: i64,
    params: EditParams,
    dest_path: String,
    options: Option<ExportOptions>,
    state: State<'_, AppState>,
) -> AppResult<()> {
    let dest_pb = std::path::PathBuf::from(&dest_path);
    // [OPTIMASI-#1] Pastikan target penulisan tidak memiliki '..' dan berekstensi gambar valid.
    validate_writable_image_path(&dest_pb)?;
    let db = state.db.clone();
    tokio::task::spawn_blocking(move || {
        let rec = db.get_photo_path_record(photo_id)?;
        let img = apply_exif_orientation(decode_image_flex(&rec.path)?, rec.orientation);
        let rendered = apply_edit_pipeline(&img, &params);
        if let Some(opts) = options {
            export_image_with_options(&rendered, &dest_pb, &opts)?;
        } else {
            let ext = dest_pb
                .extension()
                .and_then(|e| e.to_str())
                .map(|s| s.to_ascii_lowercase())
                .unwrap_or_default();
            let inferred = match ext.as_str() {
                "png" => Some(crate::imaging::params::ExportFormat::Png),
                "webp" => Some(crate::imaging::params::ExportFormat::Webp),
                "jpg" | "jpeg" => Some(crate::imaging::params::ExportFormat::Jpeg),
                _ => None,
            };
            if let Some(format) = inferred {
                let opts = ExportOptions {
                    format,
                    quality: 94,
                    preserve_exif: true,
                };
                export_image_with_options(&rendered, &dest_pb, &opts)?;
            } else {
                let tmp = crate::library::file_ops::make_unique_temp_path(&dest_pb, &ext);
                rendered.save(&tmp)?;
                std::fs::rename(&tmp, &dest_pb)?;
            }
        }
        Ok(())
    })
    .await
    .map_err(|e| AppError::Internal(format!("Task join error: {e}")))?
}

#[tauri::command]
pub async fn load_edit_sidecar(
    photo_id: i64,
    state: State<'_, AppState>,
) -> AppResult<Option<EditParams>> {
    let db = state.db.clone();
    tokio::task::spawn_blocking(move || {
        let rec = db.get_photo_path_record(photo_id)?;
        read_sidecar(&rec.path)
    })
    .await
    .map_err(|e| AppError::Internal(format!("Task join error: {e}")))?
}

#[tauri::command]
pub async fn save_edit_sidecar(
    photo_id: i64,
    params: EditParams,
    state: State<'_, AppState>,
) -> AppResult<()> {
    let db = state.db.clone();
    tokio::task::spawn_blocking(move || {
        let rec = db.get_photo_path_record(photo_id)?;
        write_sidecar(&rec.path, &params)
    })
    .await
    .map_err(|e| AppError::Internal(format!("Task join error: {e}")))?
}

#[tauri::command]
pub async fn revert_photo_edits(photo_id: i64, state: State<'_, AppState>) -> AppResult<()> {
    let db = state.db.clone();
    tokio::task::spawn_blocking(move || {
        let rec = db.get_photo_path_record(photo_id)?;
        remove_sidecar(&rec.path)
    })
    .await
    .map_err(|e| AppError::Internal(format!("Task join error: {e}")))?
}

#[derive(Debug, Clone, serde::Serialize)]
#[serde(rename_all = "camelCase")]
pub struct BatchProgressEvent {
    pub completed: usize,
    pub total: usize,
}

#[tauri::command]
pub async fn batch_export_edited(
    photo_ids: Vec<i64>,
    params: EditParams,
    dest_dir: String,
    options: ExportOptions,
    app: AppHandle,
    state: State<'_, AppState>,
) -> AppResult<usize> {
    let dest_pb = std::path::PathBuf::from(&dest_dir);
    validate_safe_path(&dest_pb)?;
    let db = state.db.clone();
    tokio::task::spawn_blocking(move || {
        batch_export_edited_sync(
            &db,
            &photo_ids,
            &params,
            &dest_pb,
            &options,
            |completed, total| {
                let _ = app.emit(
                    "photopeak://batch-progress",
                    BatchProgressEvent { completed, total },
                );
            },
        )
    })
    .await
    .map_err(|e| AppError::Internal(format!("Task join error: {e}")))?
}
