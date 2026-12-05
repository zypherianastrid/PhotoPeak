use std::fs::File;
use std::io::{BufReader, Read};
use std::path::Path;
use std::time::UNIX_EPOCH;

use chrono::NaiveDateTime;
use exif::{In, Tag, Value};

use crate::error::AppResult;

#[derive(Debug, Clone)]
pub struct ExtractedMetadata {
    pub size_bytes: u64,
    pub width: u32,
    pub height: u32,
    pub orientation: u8,
    pub taken_at: i64,
    pub modified_at: i64,
    pub camera_make: Option<String>,
    pub camera_model: Option<String>,
    pub lens_model: Option<String>,
    pub iso: Option<u32>,
    pub aperture: Option<String>,
    pub shutter_speed: Option<String>,
    pub focal_length: Option<String>,
    pub gps_lat: Option<f64>,
    pub gps_lng: Option<f64>,
}

fn system_time_to_ms(time: std::time::SystemTime) -> i64 {
    time.duration_since(UNIX_EPOCH)
        .map(|d| d.as_millis() as i64)
        .unwrap_or(0)
}

fn clean_exif_ascii(value: &Value) -> Option<String> {
    if let Value::Ascii(ref vec) = value {
        let joined: String = vec
            .iter()
            .filter_map(|bytes| std::str::from_utf8(bytes).ok())
            .collect::<Vec<_>>()
            .join(" ");
        let trimmed = joined.trim().trim_matches('\0').to_string();
        if !trimmed.is_empty() {
            return Some(trimmed);
        }
    }
    None
}

fn parse_exif_datetime_ms(text: &str) -> Option<i64> {
    let clean = text.trim().trim_matches('\0');
    NaiveDateTime::parse_from_str(clean, "%Y:%m:%d %H:%M:%S")
        .ok()
        .map(|dt| dt.and_utc().timestamp_millis())
}

fn parse_gps_coord(value: &Value, ref_dir: Option<&str>) -> Option<f64> {
    if let Value::Rational(ref parts) = value {
        if parts.len() >= 3 {
            let deg = parts[0].to_f64();
            let min = parts[1].to_f64();
            let sec = parts[2].to_f64();
            let mut decimal = deg + min / 60.0 + sec / 3600.0;
            if matches!(ref_dir, Some("S" | "W")) {
                decimal = -decimal;
            }
            if decimal.is_finite() {
                return Some(decimal);
            }
        }
    }
    None
}

fn format_rational_f64(value: &Value) -> Option<f64> {
    match value {
        Value::Rational(parts) if !parts.is_empty() => {
            let v = parts[0].to_f64();
            if v.is_finite() {
                Some(v)
            } else {
                None
            }
        }
        _ => None,
    }
}

fn parse_svg_num(raw: &str) -> Option<u32> {
    let clean: String = raw
        .trim()
        .chars()
        .take_while(|c| c.is_ascii_digit() || *c == '.')
        .collect();
    clean
        .parse::<f64>()
        .ok()
        .filter(|v| *v > 0.0 && *v <= 32768.0)
        .map(|v| v.round() as u32)
}

fn extract_svg_attr(tag: &str, attr: &str) -> Option<String> {
    let needle_dq = format!("{attr}=\"");
    let needle_sq = format!("{attr}='");
    if let Some(pos) = tag.find(&needle_dq) {
        let rest = &tag[pos + needle_dq.len()..];
        if let Some(end) = rest.find('"') {
            return Some(rest[..end].to_string());
        }
    }
    if let Some(pos) = tag.find(&needle_sq) {
        let rest = &tag[pos + needle_sq.len()..];
        if let Some(end) = rest.find('\'') {
            return Some(rest[..end].to_string());
        }
    }
    None
}

fn parse_svg_dimensions(path: &Path) -> (u32, u32) {
    let Ok(mut file) = File::open(path) else {
        return (512, 512);
    };
    let mut buf = vec![0u8; 16384];
    let n = file.read(&mut buf).unwrap_or(0);
    let head = String::from_utf8_lossy(&buf[..n]);
    let Some(svg_start) = head.find("<svg") else {
        return (512, 512);
    };
    let after_start = &head[svg_start..];
    let svg_tag = match after_start.find('>') {
        Some(end) => &after_start[..end],
        None => after_start,
    };

    if let (Some(w_raw), Some(h_raw)) = (
        extract_svg_attr(svg_tag, "width"),
        extract_svg_attr(svg_tag, "height"),
    ) {
        if let (Some(w), Some(h)) = (parse_svg_num(&w_raw), parse_svg_num(&h_raw)) {
            return (w, h);
        }
    }

    if let Some(vb) = extract_svg_attr(svg_tag, "viewBox") {
        let nums: Vec<f64> = vb
            .split(|c: char| c.is_whitespace() || c == ',')
            .filter(|s| !s.is_empty())
            .filter_map(|s| s.parse::<f64>().ok())
            .collect();
        if nums.len() >= 4 && nums[2] > 0.0 && nums[3] > 0.0 {
            return (
                nums[2].round().clamp(1.0, 32768.0) as u32,
                nums[3].round().clamp(1.0, 32768.0) as u32,
            );
        }
    }

    (512, 512)
}

fn parse_avif_ispe_dimensions(path: &Path) -> Option<(u32, u32)> {
    let mut file = File::open(path).ok()?;
    let mut buf = vec![0u8; 65536];
    let n = file.read(&mut buf).ok()?;
    let data = &buf[..n];
    if data.len() < 16 {
        return None;
    }
    for pos in 0..=data.len() - 16 {
        if &data[pos..pos + 4] == b"ispe" {
            // ispe fullbox layout: 4 bytes tag ('ispe') + 4 bytes version/flags + u32 width + u32 height
            let w =
                u32::from_be_bytes([data[pos + 8], data[pos + 9], data[pos + 10], data[pos + 11]]);
            let h = u32::from_be_bytes([
                data[pos + 12],
                data[pos + 13],
                data[pos + 14],
                data[pos + 15],
            ]);
            if (1..=32768).contains(&w) && (1..=32768).contains(&h) {
                return Some((w, h));
            }
        }
    }
    None
}

/// Extracts dimensions, file timestamps, and EXIF metadata from an image path.
pub fn extract_metadata(path: &Path) -> AppResult<ExtractedMetadata> {
    let fs_meta = std::fs::metadata(path)?;
    let size_bytes = fs_meta.len();
    let modified_at = fs_meta.modified().map(system_time_to_ms).unwrap_or(0);

    let ext = path
        .extension()
        .and_then(|e| e.to_str())
        .map(|e| e.to_ascii_lowercase())
        .unwrap_or_default();

    let (width, height) = if ext == "svg" {
        parse_svg_dimensions(path)
    } else {
        image::ImageReader::open(path)
            .ok()
            .and_then(|r| r.with_guessed_format().ok())
            .and_then(|r| r.into_dimensions().ok())
            .or_else(|| {
                if ext == "avif" || ext == "aviv" {
                    parse_avif_ispe_dimensions(path)
                } else {
                    None
                }
            })
            .unwrap_or((0, 0))
    };

    let mut result = ExtractedMetadata {
        size_bytes,
        width,
        height,
        orientation: 1,
        taken_at: modified_at,
        modified_at,
        camera_make: None,
        camera_model: None,
        lens_model: None,
        iso: None,
        aperture: None,
        shutter_speed: None,
        focal_length: None,
        gps_lat: None,
        gps_lng: None,
    };

    if ext == "svg" || crate::library::indexer::is_supported_video(path) {
        return Ok(result);
    }

    if let Ok(file) = File::open(path) {
        let mut reader = BufReader::new(file);
        if let Ok(exif_data) = exif::Reader::new().read_from_container(&mut reader) {
            if let Some(field) = exif_data.get_field(Tag::Orientation, In::PRIMARY) {
                if let Some(v) = field.value.get_uint(0) {
                    if (1..=8).contains(&v) {
                        result.orientation = v as u8;
                    }
                }
            }

            if let Some(field) = exif_data.get_field(Tag::DateTimeOriginal, In::PRIMARY) {
                if let Some(text) = clean_exif_ascii(&field.value) {
                    if let Some(ms) = parse_exif_datetime_ms(&text) {
                        result.taken_at = ms;
                    }
                }
            }

            result.camera_make = exif_data
                .get_field(Tag::Make, In::PRIMARY)
                .and_then(|f| clean_exif_ascii(&f.value));

            result.camera_model = exif_data
                .get_field(Tag::Model, In::PRIMARY)
                .and_then(|f| clean_exif_ascii(&f.value));

            result.lens_model = exif_data
                .get_field(Tag::LensModel, In::PRIMARY)
                .and_then(|f| clean_exif_ascii(&f.value));

            if let Some(field) = exif_data.get_field(Tag::PhotographicSensitivity, In::PRIMARY) {
                result.iso = field.value.get_uint(0);
            }

            if let Some(field) = exif_data.get_field(Tag::FNumber, In::PRIMARY) {
                if let Some(fnum) = format_rational_f64(&field.value) {
                    result.aperture = Some(format!("f/{fnum:.1}"));
                }
            }

            if let Some(field) = exif_data.get_field(Tag::ExposureTime, In::PRIMARY) {
                result.shutter_speed =
                    Some(field.display_value().with_unit(&exif_data).to_string());
            }

            if let Some(field) = exif_data.get_field(Tag::FocalLength, In::PRIMARY) {
                if let Some(fl) = format_rational_f64(&field.value) {
                    result.focal_length = Some(format!("{fl:.0} mm"));
                }
            }

            let lat_ref = exif_data
                .get_field(Tag::GPSLatitudeRef, In::PRIMARY)
                .and_then(|f| clean_exif_ascii(&f.value));
            let lng_ref = exif_data
                .get_field(Tag::GPSLongitudeRef, In::PRIMARY)
                .and_then(|f| clean_exif_ascii(&f.value));

            result.gps_lat = exif_data
                .get_field(Tag::GPSLatitude, In::PRIMARY)
                .and_then(|f| parse_gps_coord(&f.value, lat_ref.as_deref()));
            result.gps_lng = exif_data
                .get_field(Tag::GPSLongitude, In::PRIMARY)
                .and_then(|f| parse_gps_coord(&f.value, lng_ref.as_deref()));
        }
    }

    // Swap stored display dimensions when EXIF orientation rotates 90/270 degrees
    if matches!(result.orientation, 5..=8) {
        std::mem::swap(&mut result.width, &mut result.height);
    }

    Ok(result)
}
