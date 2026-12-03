use std::fs;
use std::path::Path;

use crate::error::{AppError, AppResult};
use crate::library::db::LibraryDb;
use crate::library::indexer::DEFAULT_THUMB_MAX_EDGE;
use crate::library::thumbnail::get_or_create_thumbnail;

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum ProtocolRoute {
    Thumb(i64),
    Image(i64),
}

#[derive(Debug, Clone)]
pub struct ProtocolPayload {
    pub mime_type: &'static str,
    pub bytes: Vec<u8>,
}

pub fn parse_protocol_route(uri_path: &str) -> Option<ProtocolRoute> {
    if uri_path.contains("..") {
        return None;
    }
    let clean = uri_path.trim_start_matches('/');
    let mut parts = clean.split('/');
    let kind = parts.next()?;
    let id_str = parts.next()?;
    if parts.next().is_some() {
        return None;
    }
    let id = id_str.parse::<i64>().ok()?;
    if id <= 0 {
        return None;
    }
    match kind {
        "thumb" => Some(ProtocolRoute::Thumb(id)),
        "image" => Some(ProtocolRoute::Image(id)),
        _ => None,
    }
}

pub fn mime_from_path(path: &Path) -> &'static str {
    match path
        .extension()
        .and_then(|e| e.to_str())
        .map(|s| s.to_ascii_lowercase())
        .as_deref()
    {
        Some("jpg" | "jpeg" | "jpe" | "jfif") => "image/jpeg",
        Some("png" | "apng") => "image/png",
        Some("gif") => "image/gif",
        Some("webp") => "image/webp",
        Some("avif" | "aviv") => "image/avif",
        Some("bmp" | "dib") => "image/bmp",
        Some("tif" | "tiff") => "image/tiff",
        Some("ico") => "image/x-icon",
        Some("svg") => "image/svg+xml",
        Some("tga") => "image/x-tga",
        Some("qoi") => "image/qoi",
        _ => "application/octet-stream",
    }
}

pub fn sniff_mime_from_bytes(bytes: &[u8]) -> Option<&'static str> {
    if bytes.len() >= 3 && bytes[0..3] == [0xFF, 0xD8, 0xFF] {
        return Some("image/jpeg");
    }
    if bytes.starts_with(b"\x89PNG\r\n\x1a\n") {
        return Some("image/png");
    }
    if bytes.starts_with(b"GIF87a") || bytes.starts_with(b"GIF89a") {
        return Some("image/gif");
    }
    if bytes.len() >= 12 && &bytes[0..4] == b"RIFF" && &bytes[8..12] == b"WEBP" {
        return Some("image/webp");
    }
    if bytes.starts_with(b"BM") {
        return Some("image/bmp");
    }
    if bytes.len() >= 12 && &bytes[4..8] == b"ftyp" {
        let brand = &bytes[8..12];
        if brand == b"avif" || brand == b"avis" || brand == b"mif1" {
            return Some("image/avif");
        }
    }
    if let Ok(head) = std::str::from_utf8(&bytes[..bytes.len().min(512)]) {
        let trimmed = head.trim_start();
        if trimmed.starts_with("<svg") || (trimmed.starts_with("<?xml") && trimmed.contains("<svg"))
        {
            return Some("image/svg+xml");
        }
    }
    None
}

pub fn resolve_protocol_response(
    db: &LibraryDb,
    cache_dir: &Path,
    uri_path: &str,
) -> AppResult<ProtocolPayload> {
    let route = parse_protocol_route(uri_path)
        .ok_or_else(|| AppError::InvalidPath(format!("Invalid protocol route: {uri_path}")))?;

    match route {
        ProtocolRoute::Thumb(photo_id) => {
            let record = db.get_photo_path_record(photo_id)?;
            let thumb_path = match record.thumb_path {
                Some(ref existing) if existing.exists() => existing.clone(),
                _ => {
                    let generated = get_or_create_thumbnail(
                        &record.path,
                        record.orientation,
                        cache_dir,
                        DEFAULT_THUMB_MAX_EDGE,
                    )?;
                    let _ = db.update_thumb_path(photo_id, &generated);
                    generated
                }
            };
            let bytes = fs::read(&thumb_path)?;
            let mime_type =
                sniff_mime_from_bytes(&bytes).unwrap_or_else(|| mime_from_path(&thumb_path));
            Ok(ProtocolPayload { mime_type, bytes })
        }
        ProtocolRoute::Image(photo_id) => {
            let record = db.get_photo_path_record(photo_id)?;
            if !record.path.is_file() {
                return Err(AppError::NotFound(format!(
                    "Image file missing: {}",
                    record.path.display()
                )));
            }
            let bytes = fs::read(&record.path)?;
            let mime_type =
                sniff_mime_from_bytes(&bytes).unwrap_or_else(|| mime_from_path(&record.path));
            Ok(ProtocolPayload { mime_type, bytes })
        }
    }
}
