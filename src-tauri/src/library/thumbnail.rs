use std::fs;
use std::path::{Path, PathBuf};

use fast_image_resize as fr;
use image::{DynamicImage, ImageFormat};
use rayon::prelude::*;
use serde::Serialize;
use sha2::{Digest, Sha256};

use crate::error::{AppError, AppResult};
use crate::library::indexer::is_supported_video;

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct CacheInfo {
    pub file_count: usize,
    pub total_bytes: u64,
    pub cache_dir: String,
}

/// Applies EXIF orientation tag (1..=8) to a decoded DynamicImage.
pub fn apply_exif_orientation(img: DynamicImage, orientation: u8) -> DynamicImage {
    match orientation {
        2 => img.fliph(),
        3 => img.rotate180(),
        4 => img.flipv(),
        5 => img.rotate90().fliph(),
        6 => img.rotate90(),
        7 => img.rotate270().fliph(),
        8 => img.rotate270(),
        _ => img,
    }
}

fn cache_key(source_path: &Path, max_edge: u32) -> String {
    let mut hasher = Sha256::new();
    hasher.update(source_path.to_string_lossy().as_bytes());
    hasher.update(max_edge.to_le_bytes());
    let modified_ns = fs::metadata(source_path)
        .and_then(|m| m.modified())
        .ok()
        .and_then(|t| t.duration_since(std::time::UNIX_EPOCH).ok())
        .map(|d| d.as_nanos())
        .unwrap_or(0);
    hasher.update(modified_ns.to_le_bytes());
    let digest = hasher.finalize();
    digest.iter().take(16).map(|b| format!("{b:02x}")).collect()
}

pub fn thumbnail_cache_path(source_path: &Path, cache_dir: &Path, max_edge: u32) -> PathBuf {
    let key = cache_key(source_path, max_edge);
    let shard = &key[..2];
    cache_dir
        .join("thumbs")
        .join(shard)
        .join(format!("{key}.webp"))
}

fn resize_with_fast_image_resize(
    src: &DynamicImage,
    dst_w: u32,
    dst_h: u32,
) -> AppResult<DynamicImage> {
    let rgba = src.to_rgba8();
    let src_image = fr::images::Image::from_vec_u8(
        src.width(),
        src.height(),
        rgba.into_raw(),
        fr::PixelType::U8x4,
    )
    .map_err(|e| AppError::Internal(format!("Resize source error: {e}")))?;

    let mut dst_image = fr::images::Image::new(dst_w, dst_h, fr::PixelType::U8x4);
    let mut resizer = fr::Resizer::new();
    let options =
        fr::ResizeOptions::new().resize_alg(fr::ResizeAlg::Convolution(fr::FilterType::Bilinear));

    resizer
        .resize(&src_image, &mut dst_image, &options)
        .map_err(|e| AppError::Internal(format!("Resize error: {e}")))?;

    let buf = image::RgbaImage::from_raw(dst_w, dst_h, dst_image.into_vec())
        .ok_or_else(|| AppError::Internal("Failed to construct resized RGBA buffer".to_string()))?;
    Ok(DynamicImage::ImageRgba8(buf))
}

/// Decodes an image file by content signature when extension alone is non-standard (e.g. .jfif, .aviv).
pub fn decode_image_flex(path: &Path) -> AppResult<DynamicImage> {
    let reader = image::ImageReader::open(path)?.with_guessed_format()?;
    Ok(reader.decode()?)
}

/// Returns an existing cached WebP thumbnail or generates one with SIMD fast_image_resize.
pub fn get_or_create_thumbnail(
    source_path: &Path,
    orientation: u8,
    cache_dir: &Path,
    max_edge: u32,
) -> AppResult<PathBuf> {
    let ext = source_path
        .extension()
        .and_then(|e| e.to_str())
        .map(|e| e.to_ascii_lowercase())
        .unwrap_or_default();
    if ext == "svg" || is_supported_video(source_path) {
        return Ok(source_path.to_path_buf());
    }

    let thumb_path = thumbnail_cache_path(source_path, cache_dir, max_edge);
    if thumb_path.exists() {
        return Ok(thumb_path);
    }

    if let Some(parent) = thumb_path.parent() {
        fs::create_dir_all(parent)?;
    }

    let decoded = match decode_image_flex(source_path) {
        Ok(img) => img,
        Err(err) => {
            // For AVIF/AVIV containers without native dav1d C decoder, serve original bytes to WebView2 directly.
            if ext == "avif" || ext == "aviv" {
                return Ok(source_path.to_path_buf());
            }
            return Err(err);
        }
    };
    let oriented = apply_exif_orientation(decoded, orientation);
    let (w, h) = (oriented.width().max(1), oriented.height().max(1));

    let resized = if w <= max_edge && h <= max_edge {
        oriented
    } else {
        let scale = f64::from(max_edge) / f64::from(w.max(h));
        let dst_w = ((f64::from(w) * scale).round() as u32).max(1);
        let dst_h = ((f64::from(h) * scale).round() as u32).max(1);
        resize_with_fast_image_resize(&oriented, dst_w, dst_h)?
    };

    let tmp_path = thumb_path.with_extension("webp.tmp");
    resized.save_with_format(&tmp_path, ImageFormat::WebP)?;
    fs::rename(&tmp_path, &thumb_path)?;
    Ok(thumb_path)
}

/// Generates thumbnails in parallel using Rayon.
pub fn generate_thumbnails_batch(
    items: &[(PathBuf, u8)],
    cache_dir: &Path,
    max_edge: u32,
) -> Vec<AppResult<PathBuf>> {
    items
        .par_iter()
        .map(|(path, orientation)| get_or_create_thumbnail(path, *orientation, cache_dir, max_edge))
        .collect()
}

pub fn get_cache_stats(cache_dir: &Path) -> AppResult<CacheInfo> {
    let thumbs_dir = cache_dir.join("thumbs");
    let mut file_count = 0usize;
    let mut total_bytes = 0u64;

    if thumbs_dir.exists() {
        for entry in walkdir::WalkDir::new(&thumbs_dir).into_iter().flatten() {
            if entry.file_type().is_file() {
                file_count += 1;
                if let Ok(meta) = entry.metadata() {
                    total_bytes += meta.len();
                }
            }
        }
    }

    Ok(CacheInfo {
        file_count,
        total_bytes,
        cache_dir: thumbs_dir.to_string_lossy().to_string(),
    })
}

pub fn clear_cache_dir(cache_dir: &Path) -> AppResult<()> {
    let thumbs_dir = cache_dir.join("thumbs");
    if thumbs_dir.exists() {
        fs::remove_dir_all(&thumbs_dir)?;
    }
    fs::create_dir_all(&thumbs_dir)?;
    Ok(())
}
