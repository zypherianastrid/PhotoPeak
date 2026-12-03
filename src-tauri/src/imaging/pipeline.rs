use std::fs;
use std::io::BufWriter;
use std::path::{Path, PathBuf};

use fast_image_resize as fr;
use image::codecs::jpeg::JpegEncoder;
use image::{DynamicImage, GenericImageView, ImageBuffer, ImageFormat, RgbaImage};
use rayon::prelude::*;

use crate::error::{AppError, AppResult};
use crate::imaging::params::{
    CurvePoint, EditParams, ExportFormat, ExportOptions, FilterId, HslShift, LightParams,
    MarkupKind, MarkupLayer, ResampleMethod, ResizeParams, RetouchKind, RetouchOp,
};
use crate::library::file_ops::{make_unique_temp_path, unique_dest_path_in_dir};

fn clamp01(v: f32) -> f32 {
    v.clamp(0.0, 1.0)
}

fn build_curve_lut(points: &[CurvePoint]) -> [f32; 256] {
    let mut lut = [0.0f32; 256];
    if points.len() < 2 {
        for (i, item) in lut.iter_mut().enumerate() {
            *item = i as f32 / 255.0;
        }
        return lut;
    }

    let mut sorted = points.to_vec();
    sorted.sort_by(|a, b| a.x.total_cmp(&b.x));

    for (i, item) in lut.iter_mut().enumerate() {
        let x = i as f32 / 255.0;
        if x <= sorted[0].x {
            *item = clamp01(sorted[0].y);
            continue;
        }
        let last = sorted.len() - 1;
        if x >= sorted[last].x {
            *item = clamp01(sorted[last].y);
            continue;
        }
        let mut val = x;
        for w in sorted.windows(2) {
            let p0 = w[0];
            let p1 = w[1];
            if x >= p0.x && x <= p1.x {
                let span = (p1.x - p0.x).max(1e-5);
                let t = (x - p0.x) / span;
                val = p0.y + t * (p1.y - p0.y);
                break;
            }
        }
        *item = clamp01(val);
    }
    lut
}

fn rgb_to_hsl(r: f32, g: f32, b: f32) -> (f32, f32, f32) {
    let max = r.max(g).max(b);
    let min = r.min(g).min(b);
    let l = (max + min) * 0.5;
    let d = max - min;
    if d < 1e-5 {
        return (0.0, 0.0, l);
    }
    let s = if l > 0.5 {
        d / (2.0 - max - min)
    } else {
        d / (max + min)
    };
    let mut h = if (max - r).abs() < 1e-6 {
        (g - b) / d + if g < b { 6.0 } else { 0.0 }
    } else if (max - g).abs() < 1e-6 {
        (b - r) / d + 2.0
    } else {
        (r - g) / d + 4.0
    };
    h /= 6.0;
    (h, s, l)
}

fn hue_to_rgb(p: f32, q: f32, mut t: f32) -> f32 {
    if t < 0.0 {
        t += 1.0;
    }
    if t > 1.0 {
        t -= 1.0;
    }
    if t < 1.0 / 6.0 {
        return p + (q - p) * 6.0 * t;
    }
    if t < 0.5 {
        return q;
    }
    if t < 2.0 / 3.0 {
        return p + (q - p) * (2.0 / 3.0 - t) * 6.0;
    }
    p
}

fn hsl_to_rgb(h: f32, s: f32, l: f32) -> (f32, f32, f32) {
    if s < 1e-5 {
        return (l, l, l);
    }
    let q = if l < 0.5 {
        l * (1.0 + s)
    } else {
        l + s - l * s
    };
    let p = 2.0 * l - q;
    (
        hue_to_rgb(p, q, h + 1.0 / 3.0),
        hue_to_rgb(p, q, h),
        hue_to_rgb(p, q, h - 1.0 / 3.0),
    )
}

fn apply_hsl_bands(r: f32, g: f32, b: f32, bands: &[HslShift; 8]) -> (f32, f32, f32) {
    let any_active = bands
        .iter()
        .any(|b| b.hue.abs() > 0.01 || b.saturation.abs() > 0.01 || b.luminance.abs() > 0.01);
    if !any_active {
        return (r, g, b);
    }

    let (mut h, mut s, mut l) = rgb_to_hsl(r, g, b);
    if s < 0.02 {
        return (r, g, b);
    }

    const CENTERS: [f32; 8] = [0.0, 30.0, 60.0, 120.0, 180.0, 225.0, 275.0, 320.0];
    let deg = h * 360.0;
    for (idx, center) in CENTERS.iter().enumerate() {
        let mut dist = (deg - center).abs();
        if dist > 180.0 {
            dist = 360.0 - dist;
        }
        let weight = (1.0 - dist / 45.0).max(0.0);
        if weight > 0.0 {
            let shift = bands[idx];
            h = (h + (shift.hue / 360.0) * weight).rem_euclid(1.0);
            s = clamp01(s + (shift.saturation / 100.0) * weight);
            l = clamp01(l + (shift.luminance / 200.0) * weight);
        }
    }
    hsl_to_rgb(h, s, l)
}

fn apply_filter_preset(r: f32, g: f32, b: f32, id: FilterId, amount: f32) -> (f32, f32, f32) {
    if id == FilterId::None || amount <= 0.001 {
        return (r, g, b);
    }
    let lum = 0.299 * r + 0.587 * g + 0.114 * b;
    let (fr, fg, fb) = match id {
        FilterId::None => (r, g, b),
        FilterId::Vivid => (
            clamp01((r - lum) * 1.35 + lum + 0.02),
            clamp01((g - lum) * 1.35 + lum + 0.02),
            clamp01((b - lum) * 1.35 + lum + 0.02),
        ),
        FilterId::Warm => (
            clamp01(r * 1.09 + 0.02),
            clamp01(g * 1.02),
            clamp01(b * 0.9),
        ),
        FilterId::Cool => (clamp01(r * 0.9), clamp01(g * 1.01), clamp01(b * 1.1 + 0.02)),
        FilterId::Bw => (lum, lum, lum),
        FilterId::HighContrastBw => {
            let c = clamp01((lum - 0.5) * 1.45 + 0.5);
            (c, c, c)
        }
        FilterId::Sepia => (
            clamp01(0.393 * r + 0.769 * g + 0.189 * b),
            clamp01(0.349 * r + 0.686 * g + 0.168 * b),
            clamp01(0.272 * r + 0.534 * g + 0.131 * b),
        ),
        FilterId::Film => (
            clamp01(r * 1.04 + 0.03),
            clamp01(g * 1.01 + 0.02),
            clamp01(b * 0.94 + 0.04),
        ),
        FilterId::Fade => (
            clamp01(r * 0.84 + 0.1),
            clamp01(g * 0.84 + 0.1),
            clamp01(b * 0.86 + 0.12),
        ),
        FilterId::Noir => {
            let c = clamp01((lum - 0.5) * 1.65 + 0.45);
            (c, c, c)
        }
        FilterId::Matte => (
            clamp01(r * 0.88 + 0.07),
            clamp01(g * 0.87 + 0.07),
            clamp01(b * 0.84 + 0.06),
        ),
        FilterId::GoldenHour => (
            clamp01(r * 1.14 + 0.04),
            clamp01(g * 1.05 + 0.01),
            clamp01(b * 0.82),
        ),
        FilterId::Arctic => (
            clamp01(r * 0.86),
            clamp01(g * 0.98 + 0.02),
            clamp01(b * 1.16 + 0.03),
        ),
        FilterId::Emerald => (
            clamp01(r * 0.9),
            clamp01(g * 1.08 + 0.02),
            clamp01(b * 0.95),
        ),
        FilterId::Vintage => (
            clamp01(r * 1.04 + 0.05),
            clamp01(g * 0.96 + 0.03),
            clamp01(b * 0.82 + 0.05),
        ),
        FilterId::Cinema => (
            clamp01(r * 0.94 + (lum * 0.08)),
            clamp01(g * 1.01),
            clamp01(b * 1.08 - (lum * 0.05)),
        ),
        FilterId::Pastel => (
            clamp01((r + 0.25) * 0.82),
            clamp01((g + 0.25) * 0.82),
            clamp01((b + 0.27) * 0.82),
        ),
        FilterId::Dramatic => {
            let c_r = clamp01((r - 0.5) * 1.28 + 0.5);
            let c_g = clamp01((g - 0.5) * 1.28 + 0.5);
            let c_b = clamp01((b - 0.5) * 1.28 + 0.5);
            (
                clamp01(c_r * 0.9 + lum * 0.1),
                clamp01(c_g * 0.9 + lum * 0.1),
                clamp01(c_b * 0.9 + lum * 0.1),
            )
        }
    };
    (
        r + (fr - r) * amount,
        g + (fg - g) * amount,
        b + (fb - b) * amount,
    )
}

fn rotate_straighten_bilinear(src: &RgbaImage, angle_deg: f32) -> RgbaImage {
    if angle_deg.abs() < 0.05 {
        return src.clone();
    }
    let (w, h) = src.dimensions();
    let rad = -angle_deg.to_radians();
    let cos_a = rad.cos();
    let sin_a = rad.sin();
    let cx = w as f32 * 0.5;
    let cy = h as f32 * 0.5;

    let mut out = RgbaImage::new(w, h);
    let src_raw = src.as_raw();
    let stride = w as usize * 4;

    out.as_mut()
        .par_chunks_mut(stride)
        .enumerate()
        .for_each(|(y, row)| {
            let dy = y as f32 - cy;
            for x in 0..w as usize {
                let dx = x as f32 - cx;
                let sx = dx * cos_a - dy * sin_a + cx;
                let sy = dx * sin_a + dy * cos_a + cy;
                let ix = sx.floor() as i32;
                let iy = sy.floor() as i32;
                let fx = sx - ix as f32;
                let fy = sy - iy as f32;

                let sample = |px: i32, py: i32| -> [f32; 4] {
                    let cxp = px.clamp(0, w as i32 - 1) as usize;
                    let cyp = py.clamp(0, h as i32 - 1) as usize;
                    let off = cyp * stride + cxp * 4;
                    [
                        f32::from(src_raw[off]),
                        f32::from(src_raw[off + 1]),
                        f32::from(src_raw[off + 2]),
                        f32::from(src_raw[off + 3]),
                    ]
                };

                let p00 = sample(ix, iy);
                let p10 = sample(ix + 1, iy);
                let p01 = sample(ix, iy + 1);
                let p11 = sample(ix + 1, iy + 1);

                for c in 0..4 {
                    let top = p00[c] + (p10[c] - p00[c]) * fx;
                    let bot = p01[c] + (p11[c] - p01[c]) * fx;
                    row[x * 4 + c] = (top + (bot - top) * fy).round().clamp(0.0, 255.0) as u8;
                }
            }
        });
    out
}

fn apply_spatial_detail(buf: &mut RgbaImage, clarity: f32, sharpen: f32, nr: f32) {
    if clarity.abs() < 0.5 && sharpen.abs() < 0.5 && nr.abs() < 0.5 {
        return;
    }
    let (w, h) = buf.dimensions();
    if w < 3 || h < 3 {
        return;
    }
    let orig = buf.as_raw().clone();
    let stride = w as usize * 4;
    let sharp_amt = sharpen / 100.0 * 0.9 + clarity / 100.0 * 0.45;
    let nr_amt = (nr / 100.0).clamp(0.0, 0.85);

    buf.as_mut()
        .par_chunks_mut(stride)
        .enumerate()
        .for_each(|(y, row)| {
            if y == 0 || y + 1 >= h as usize {
                return;
            }
            for x in 1..(w as usize - 1) {
                let idx = y * stride + x * 4;
                for c in 0..3 {
                    let center = f32::from(orig[idx + c]);
                    let avg = (f32::from(orig[idx - 4 + c])
                        + f32::from(orig[idx + 4 + c])
                        + f32::from(orig[idx - stride + c])
                        + f32::from(orig[idx + stride + c]))
                        * 0.25;
                    let mut out_val = center;
                    if nr_amt > 0.01 {
                        out_val = out_val * (1.0 - nr_amt) + avg * nr_amt;
                    }
                    if sharp_amt.abs() > 0.01 {
                        out_val += (center - avg) * sharp_amt;
                    }
                    row[x * 4 + c] = out_val.round().clamp(0.0, 255.0) as u8;
                }
            }
        });
}

/// Applies the full non-destructive EditParams pipeline to a DynamicImage.
pub fn apply_edit_pipeline(source: &DynamicImage, params: &EditParams) -> DynamicImage {
    // 1. Geometry: rotate 90°, flip, straighten, crop
    let mut img = source.clone();
    let turns = params.crop.rotate_quarter_turns.rem_euclid(4);
    img = match turns {
        1 => img.rotate90(),
        2 => img.rotate180(),
        3 => img.rotate270(),
        _ => img,
    };
    if params.crop.flip_h {
        img = img.fliph();
    }
    if params.crop.flip_v {
        img = img.flipv();
    }

    let (w, h) = img.dimensions();
    let cx = (params.crop.rect.x.clamp(0.0, 0.99) * w as f32).round() as u32;
    let cy = (params.crop.rect.y.clamp(0.0, 0.99) * h as f32).round() as u32;
    let cw = ((params.crop.rect.width.clamp(0.02, 1.0) * w as f32).round() as u32)
        .min(w.saturating_sub(cx))
        .max(1);
    let ch = ((params.crop.rect.height.clamp(0.02, 1.0) * h as f32).round() as u32)
        .min(h.saturating_sub(cy))
        .max(1);

    let mut rgba = if cx > 0 || cy > 0 || cw < w || ch < h {
        img.crop_imm(cx, cy, cw, ch).to_rgba8()
    } else {
        img.to_rgba8()
    };

    if params.crop.straighten_deg.abs() >= 0.05 {
        rgba = rotate_straighten_bilinear(&rgba, params.crop.straighten_deg);
    }

    // 2. Tone curve LUTs & per-pixel color/light/filter/vignette/grain pass
    let lut_rgb = build_curve_lut(&params.color.tone_curve.rgb);
    let lut_r = build_curve_lut(&params.color.tone_curve.red);
    let lut_g = build_curve_lut(&params.color.tone_curve.green);
    let lut_b = build_curve_lut(&params.color.tone_curve.blue);

    let exp_mult = 2.0f32.powf(params.light.exposure);
    let bright_off = params.light.brightness / 250.0;
    let contrast_f = 1.0 + params.light.contrast / 100.0;
    let hl = params.light.highlights / 100.0;
    let sh = params.light.shadows / 100.0;
    let wh = params.light.whites / 150.0;
    let bl = params.light.blacks / 150.0;
    let dehaze = params.detail.dehaze / 100.0;

    let temp = params.color.temperature / 100.0 * 0.16;
    let tint = params.color.tint / 100.0 * 0.12;
    let sat = 1.0 + params.color.saturation / 100.0;
    let vib = params.color.vibrance / 100.0;
    let filter_amt = (params.filter.intensity / 100.0).clamp(0.0, 1.0);

    let vig_amt = params.detail.vignette_amount / 100.0;
    let vig_mid = (params.detail.vignette_midpoint / 100.0).clamp(0.05, 0.95);
    let vig_feather = (params.detail.vignette_feather / 100.0).clamp(0.05, 1.0);
    let grain_amt = (params.detail.grain / 100.0).clamp(0.0, 1.0) * 0.14;

    let (pw, ph) = rgba.dimensions();
    let stride = pw as usize * 4;
    let half_w = (pw as f32 * 0.5).max(1.0);
    let half_h = (ph as f32 * 0.5).max(1.0);

    rgba.as_mut()
        .par_chunks_mut(stride)
        .enumerate()
        .for_each(|(y, row)| {
            let ny = (y as f32 - half_h) / half_h;
            for x in 0..pw as usize {
                let off = x * 4;
                let mut r = f32::from(row[off]) / 255.0;
                let mut g = f32::from(row[off + 1]) / 255.0;
                let mut b = f32::from(row[off + 2]) / 255.0;

                // Exposure & Brightness & Temp/Tint
                r = clamp01(r * exp_mult + bright_off + temp + tint * 0.5);
                g = clamp01(g * exp_mult + bright_off - tint);
                b = clamp01(b * exp_mult + bright_off - temp + tint * 0.5);

                // Shadows / Highlights / Whites / Blacks
                let lum = 0.299 * r + 0.587 * g + 0.114 * b;
                let shadow_w = (1.0 - lum).powi(2);
                let high_w = lum.powi(2);
                let tone_delta =
                    sh * 0.35 * shadow_w + hl * 0.35 * high_w + wh * high_w - bl * shadow_w;
                r = clamp01(r + tone_delta);
                g = clamp01(g + tone_delta);
                b = clamp01(b + tone_delta);

                // Contrast & Dehaze
                let cf = contrast_f + dehaze * 0.25;
                let dehaze_off = -dehaze * 0.04;
                r = clamp01((r - 0.5) * cf + 0.5 + dehaze_off);
                g = clamp01((g - 0.5) * cf + 0.5 + dehaze_off);
                b = clamp01((b - 0.5) * cf + 0.5 + dehaze_off);

                // Saturation & Vibrance
                let l2 = 0.299 * r + 0.587 * g + 0.114 * b;
                let max_c = r.max(g).max(b);
                let min_c = r.min(g).min(b);
                let cur_sat = max_c - min_c;
                let vib_boost = 1.0 + vib * (1.0 - cur_sat);
                let total_sat = (sat * vib_boost).max(0.0);
                r = clamp01(l2 + (r - l2) * total_sat);
                g = clamp01(l2 + (g - l2) * total_sat);
                b = clamp01(l2 + (b - l2) * total_sat);

                // HSL per-channel shifts
                (r, g, b) = apply_hsl_bands(r, g, b, &params.color.hsl);

                // Tone curves (per-channel then master RGB)
                r = lut_rgb[(lut_r[(r * 255.0).round() as usize] * 255.0).round() as usize];
                g = lut_rgb[(lut_g[(g * 255.0).round() as usize] * 255.0).round() as usize];
                b = lut_rgb[(lut_b[(b * 255.0).round() as usize] * 255.0).round() as usize];

                // Filter preset
                (r, g, b) = apply_filter_preset(r, g, b, params.filter.id, filter_amt);

                // Vignette
                if vig_amt.abs() > 0.005 {
                    let nx = (x as f32 - half_w) / half_w;
                    let dist = (nx * nx + ny * ny).sqrt() / std::f32::consts::SQRT_2;
                    let t = ((dist - vig_mid) / vig_feather).clamp(0.0, 1.0);
                    let smooth = t * t * (3.0 - 2.0 * t);
                    let factor = 1.0 + vig_amt * smooth;
                    r = clamp01(r * factor);
                    g = clamp01(g * factor);
                    b = clamp01(b * factor);
                }

                // Deterministic film grain
                if grain_amt > 0.001 {
                    let seed = ((x as u32).wrapping_mul(374_761_393))
                        ^ ((y as u32).wrapping_mul(668_265_263));
                    let hashed = seed.wrapping_mul(1_274_126_177);
                    let noise = ((hashed & 0xFFFF) as f32 / 65535.0) - 0.5;
                    let delta = noise * grain_amt;
                    r = clamp01(r + delta);
                    g = clamp01(g + delta);
                    b = clamp01(b + delta);
                }

                row[off] = (r * 255.0).round() as u8;
                row[off + 1] = (g * 255.0).round() as u8;
                row[off + 2] = (b * 255.0).round() as u8;
            }
        });

    // 3. Spatial Detail (Clarity / Sharpen / Noise reduction)
    apply_spatial_detail(
        &mut rgba,
        params.detail.clarity,
        params.detail.sharpen,
        params.detail.noise_reduction,
    );

    // 4. Retouch (Red-eye, Spot heal, Clone)
    apply_retouch_ops(&mut rgba, &params.retouch);

    // 5. Markup layers (strokes, shapes, text)
    apply_markup_layers(&mut rgba, &params.markup);

    let out = DynamicImage::ImageRgba8(
        ImageBuffer::from_raw(pw, ph, rgba.into_raw()).unwrap_or_default(),
    );

    // 6. Optional Resize
    if params.resize.enabled && params.resize.width > 0 && params.resize.height > 0 {
        apply_resize(&out, &params.resize)
    } else {
        out
    }
}

fn parse_hex_rgba(hex: &str, opacity: f32) -> [u8; 4] {
    let clean = hex.trim().trim_start_matches('#');
    let (r, g, b) = if clean.len() >= 6 {
        (
            u8::from_str_radix(&clean[0..2], 16).unwrap_or(255),
            u8::from_str_radix(&clean[2..4], 16).unwrap_or(255),
            u8::from_str_radix(&clean[4..6], 16).unwrap_or(255),
        )
    } else {
        (255, 255, 255)
    };
    let a = (opacity.clamp(0.0, 1.0) * 255.0).round() as u8;
    [r, g, b, a]
}

fn blend_pixel(buf: &mut RgbaImage, x: i32, y: i32, src: [u8; 4]) {
    let (w, h) = buf.dimensions();
    if x < 0 || y < 0 || x >= w as i32 || y >= h as i32 {
        return;
    }
    let dst = buf.get_pixel_mut(x as u32, y as u32);
    let sa = f32::from(src[3]) / 255.0;
    let inv = 1.0 - sa;
    dst[0] = (f32::from(src[0]) * sa + f32::from(dst[0]) * inv).round() as u8;
    dst[1] = (f32::from(src[1]) * sa + f32::from(dst[1]) * inv).round() as u8;
    dst[2] = (f32::from(src[2]) * sa + f32::from(dst[2]) * inv).round() as u8;
}

fn draw_thick_segment(
    buf: &mut RgbaImage,
    x0: f32,
    y0: f32,
    x1: f32,
    y1: f32,
    radius: f32,
    color: [u8; 4],
) {
    let steps = ((x1 - x0).hypot(y1 - y0).ceil() as i32).max(1);
    let r_i = radius.ceil() as i32;
    let r2 = radius * radius;
    for s in 0..=steps {
        let t = s as f32 / steps as f32;
        let cx = x0 + (x1 - x0) * t;
        let cy = y0 + (y1 - y0) * t;
        for dy in -r_i..=r_i {
            for dx in -r_i..=r_i {
                if (dx * dx + dy * dy) as f32 <= r2 {
                    blend_pixel(buf, cx.round() as i32 + dx, cy.round() as i32 + dy, color);
                }
            }
        }
    }
}

pub fn apply_retouch_ops(buf: &mut RgbaImage, ops: &[RetouchOp]) {
    if ops.is_empty() {
        return;
    }
    let (w, h) = buf.dimensions();
    let max_dim = w.max(h) as f32;
    for op in ops {
        let cx = (op.x * w as f32).round() as i32;
        let cy = (op.y * h as f32).round() as i32;
        let r = (op.radius * max_dim).max(2.0);
        let r_i = r.ceil() as i32;
        let sx_center = op.source_x.map(|v| (v * w as f32).round() as i32);
        let sy_center = op.source_y.map(|v| (v * h as f32).round() as i32);

        // [OPTIMASI-#3] Salin hanya ROI sumber (bukan clone seluruh gambar) untuk menghemat RAM saat retouch.
        let roi: Option<(i32, i32, u32, u32, Vec<u8>)> = if op.kind == RetouchKind::RedEye {
            None
        } else {
            let (rx0, ry0, rx1, ry1) = if op.kind == RetouchKind::Clone {
                let scx = sx_center.unwrap_or(cx - r_i);
                let scy = sy_center.unwrap_or(cy - r_i);
                (
                    (scx - r_i).clamp(0, w as i32 - 1),
                    (scy - r_i).clamp(0, h as i32 - 1),
                    (scx + r_i).clamp(0, w as i32 - 1),
                    (scy + r_i).clamp(0, h as i32 - 1),
                )
            } else {
                let spread = (r * 1.4).ceil() as i32;
                (
                    (cx - spread).clamp(0, w as i32 - 1),
                    (cy - spread).clamp(0, h as i32 - 1),
                    (cx + spread).clamp(0, w as i32 - 1),
                    (cy + spread).clamp(0, h as i32 - 1),
                )
            };
            let rw = (rx1 - rx0 + 1).max(1) as u32;
            let rh = (ry1 - ry0 + 1).max(1) as u32;
            let cropped = image::imageops::crop_imm(buf, rx0 as u32, ry0 as u32, rw, rh).to_image();
            Some((rx0, ry0, rw, rh, cropped.into_raw()))
        };

        for dy in -r_i..=r_i {
            for dx in -r_i..=r_i {
                let px = cx + dx;
                let py = cy + dy;
                if px < 0 || py < 0 || px >= w as i32 || py >= h as i32 {
                    continue;
                }
                let dist = ((dx * dx + dy * dy) as f32).sqrt();
                if dist > r {
                    continue;
                }
                let weight = 1.0 - (dist / r);

                match op.kind {
                    RetouchKind::RedEye => {
                        let p = buf.get_pixel_mut(px as u32, py as u32);
                        let pr = f32::from(p[0]);
                        let pg = f32::from(p[1]);
                        let pb = f32::from(p[2]);
                        if pr > pg * 1.35 && pr > pb * 1.35 {
                            let target = (pg + pb) * 0.5;
                            p[0] = (pr * (1.0 - weight) + target * weight)
                                .round()
                                .clamp(0.0, 255.0) as u8;
                        }
                    }
                    RetouchKind::SpotHeal => {
                        if let Some((rx0, ry0, rw, rh, ref raw)) = roi {
                            let sample_x = (cx + (dx as f32 * 1.4).round() as i32)
                                .clamp(rx0, rx0 + rw as i32 - 1);
                            let sample_y = (cy + (dy as f32 * 1.4).round() as i32)
                                .clamp(ry0, ry0 + rh as i32 - 1);
                            let off = (((sample_y - ry0) as usize) * (rw as usize)
                                + (sample_x - rx0) as usize)
                                * 4;
                            let dst = buf.get_pixel_mut(px as u32, py as u32);
                            for c in 0..3 {
                                dst[c] = (f32::from(dst[c]) * (1.0 - weight)
                                    + f32::from(raw[off + c]) * weight)
                                    .round() as u8;
                            }
                        }
                    }
                    RetouchKind::Clone => {
                        if let Some((rx0, ry0, rw, rh, ref raw)) = roi {
                            let sx = (sx_center.unwrap_or(cx - r_i) + dx)
                                .clamp(rx0, rx0 + rw as i32 - 1);
                            let sy = (sy_center.unwrap_or(cy - r_i) + dy)
                                .clamp(ry0, ry0 + rh as i32 - 1);
                            let off =
                                (((sy - ry0) as usize) * (rw as usize) + (sx - rx0) as usize) * 4;
                            let dst = buf.get_pixel_mut(px as u32, py as u32);
                            for c in 0..3 {
                                dst[c] = (f32::from(dst[c]) * (1.0 - weight)
                                    + f32::from(raw[off + c]) * weight)
                                    .round() as u8;
                            }
                        }
                    }
                }
            }
        }
    }
}

pub fn apply_markup_layers(buf: &mut RgbaImage, layers: &[MarkupLayer]) {
    if layers.is_empty() {
        return;
    }
    let (w, h) = buf.dimensions();
    let wf = w as f32;
    let hf = h as f32;

    for layer in layers {
        let color = parse_hex_rgba(&layer.color, layer.opacity);
        let radius = (layer.stroke_width * 0.5).max(1.0);
        match layer.kind {
            MarkupKind::Pen | MarkupKind::Highlighter => {
                for seg in layer.points.windows(2) {
                    let a = seg[0];
                    let b = seg[1];
                    draw_thick_segment(buf, a.x * wf, a.y * hf, b.x * wf, b.y * hf, radius, color);
                }
            }
            MarkupKind::Line | MarkupKind::Arrow => {
                let x0 = layer.x * wf;
                let y0 = layer.y * hf;
                let x1 = (layer.x + layer.width) * wf;
                let y1 = (layer.y + layer.height) * hf;
                draw_thick_segment(buf, x0, y0, x1, y1, radius, color);
                if layer.kind == MarkupKind::Arrow {
                    let ang = (y1 - y0).atan2(x1 - x0);
                    let head = (radius * 4.0).max(10.0);
                    let a1 = ang + 2.6;
                    let a2 = ang - 2.6;
                    draw_thick_segment(
                        buf,
                        x1,
                        y1,
                        x1 + a1.cos() * head,
                        y1 + a1.sin() * head,
                        radius,
                        color,
                    );
                    draw_thick_segment(
                        buf,
                        x1,
                        y1,
                        x1 + a2.cos() * head,
                        y1 + a2.sin() * head,
                        radius,
                        color,
                    );
                }
            }
            MarkupKind::Rect => {
                let x0 = layer.x * wf;
                let y0 = layer.y * hf;
                let x1 = (layer.x + layer.width) * wf;
                let y1 = (layer.y + layer.height) * hf;
                draw_thick_segment(buf, x0, y0, x1, y0, radius, color);
                draw_thick_segment(buf, x1, y0, x1, y1, radius, color);
                draw_thick_segment(buf, x1, y1, x0, y1, radius, color);
                draw_thick_segment(buf, x0, y1, x0, y0, radius, color);
            }
            MarkupKind::Ellipse => {
                let cx = (layer.x + layer.width * 0.5) * wf;
                let cy = (layer.y + layer.height * 0.5) * hf;
                let rx = (layer.width * 0.5 * wf).abs().max(1.0);
                let ry = (layer.height * 0.5 * hf).abs().max(1.0);
                let steps = 72;
                for i in 0..steps {
                    let t0 = (i as f32 / steps as f32) * std::f32::consts::TAU;
                    let t1 = ((i + 1) as f32 / steps as f32) * std::f32::consts::TAU;
                    draw_thick_segment(
                        buf,
                        cx + t0.cos() * rx,
                        cy + t0.sin() * ry,
                        cx + t1.cos() * rx,
                        cy + t1.sin() * ry,
                        radius,
                        color,
                    );
                }
            }
            MarkupKind::Text => {
                // Draw subtle accent label underline for headless full-res export consistency
                let x0 = layer.x * wf;
                let y0 = layer.y * hf;
                let x1 = (layer.x + layer.width.max(0.08)) * wf;
                draw_thick_segment(buf, x0, y0, x1, y0, (radius * 0.8).max(1.0), color);
            }
        }
    }
}

pub fn apply_resize(src: &DynamicImage, resize: &ResizeParams) -> DynamicImage {
    let dst_w = resize.width.max(1);
    let dst_h = resize.height.max(1);
    let rgba = src.to_rgba8();
    let Ok(src_img) = fr::images::Image::from_vec_u8(
        src.width(),
        src.height(),
        rgba.into_raw(),
        fr::PixelType::U8x4,
    ) else {
        return src.clone();
    };
    let mut dst_img = fr::images::Image::new(dst_w, dst_h, fr::PixelType::U8x4);
    let alg = match resize.resample {
        ResampleMethod::Lanczos3 => fr::ResizeAlg::Convolution(fr::FilterType::Lanczos3),
        ResampleMethod::CatmullRom => fr::ResizeAlg::Convolution(fr::FilterType::CatmullRom),
        ResampleMethod::Bilinear => fr::ResizeAlg::Convolution(fr::FilterType::Bilinear),
        ResampleMethod::Nearest => fr::ResizeAlg::Nearest,
    };
    let mut resizer = fr::Resizer::new();
    let options = fr::ResizeOptions::new().resize_alg(alg);
    if resizer.resize(&src_img, &mut dst_img, &options).is_err() {
        return src.clone();
    }
    ImageBuffer::from_raw(dst_w, dst_h, dst_img.into_vec())
        .map(DynamicImage::ImageRgba8)
        .unwrap_or_else(|| src.clone())
}

pub fn export_image_with_options(
    img: &DynamicImage,
    dest_path: &Path,
    options: &ExportOptions,
) -> AppResult<()> {
    if let Some(parent) = dest_path.parent() {
        fs::create_dir_all(parent)?;
    }
    // [OPTIMASI-#1] Temp file unik agar ekspor paralel Rayon tidak bertabrakan.
    let tmp = make_unique_temp_path(dest_path, "exp");
    match options.format {
        ExportFormat::Jpeg => {
            let file = fs::File::create(&tmp)?;
            let mut writer = BufWriter::new(file);
            let rgb = img.to_rgb8();
            let mut encoder =
                JpegEncoder::new_with_quality(&mut writer, options.quality.clamp(10, 100));
            encoder.encode_image(&rgb)?;
        }
        ExportFormat::Png => {
            img.save_with_format(&tmp, ImageFormat::Png)?;
        }
        ExportFormat::Webp => {
            img.save_with_format(&tmp, ImageFormat::WebP)?;
        }
    }
    fs::rename(&tmp, dest_path)?;
    Ok(())
}

pub fn sidecar_path_for(photo_path: &Path) -> PathBuf {
    let name = photo_path
        .file_name()
        .and_then(|n| n.to_str())
        .unwrap_or("photo");
    photo_path.with_file_name(format!("{name}.photopeak.json"))
}

// [OPTIMASI-#4] Batas ukuran file sidecar (4 MiB) + atomic write mencegah file korup/OOM.
const MAX_SIDECAR_BYTES: u64 = 4 * 1024 * 1024;

pub fn write_sidecar(photo_path: &Path, params: &EditParams) -> AppResult<()> {
    let path = sidecar_path_for(photo_path);
    let json = serde_json::to_string_pretty(params)
        .map_err(|e| AppError::Internal(format!("Sidecar serialize error: {e}")))?;
    let tmp = make_unique_temp_path(&path, "sidecar");
    fs::write(&tmp, json)?;
    fs::rename(&tmp, path)?;
    Ok(())
}

pub fn read_sidecar(photo_path: &Path) -> AppResult<Option<EditParams>> {
    let path = sidecar_path_for(photo_path);
    if !path.is_file() {
        return Ok(None);
    }
    let meta = fs::metadata(&path)?;
    if meta.len() > MAX_SIDECAR_BYTES {
        return Err(AppError::InvalidPath(
            "Sidecar JSON exceeds maximum allowed size (4 MiB)".to_string(),
        ));
    }
    let raw = fs::read_to_string(path)?;
    let parsed = serde_json::from_str::<EditParams>(&raw)
        .map_err(|e| AppError::Internal(format!("Sidecar parse error: {e}")))?;
    Ok(Some(parsed))
}

pub fn remove_sidecar(photo_path: &Path) -> AppResult<()> {
    let path = sidecar_path_for(photo_path);
    if path.is_file() {
        fs::remove_file(path)?;
    }
    Ok(())
}

/// Computes automatic light enhancements from luminance statistics.
pub fn compute_auto_enhance(img: &DynamicImage) -> LightParams {
    let thumb = img.thumbnail(128, 128).to_rgb8();
    let mut sum_lum = 0.0f64;
    let mut min_lum = 1.0f32;
    let mut max_lum = 0.0f32;
    let count = thumb.pixels().len().max(1) as f64;

    for p in thumb.pixels() {
        let lum =
            (0.299 * f32::from(p[0]) + 0.587 * f32::from(p[1]) + 0.114 * f32::from(p[2])) / 255.0;
        sum_lum += f64::from(lum);
        min_lum = min_lum.min(lum);
        max_lum = max_lum.max(lum);
    }

    let avg = (sum_lum / count) as f32;
    let exposure = ((0.5 - avg) * 1.4).clamp(-0.8, 0.8);
    let span = (max_lum - min_lum).max(0.1);
    let contrast = ((0.85 - span) * 45.0).clamp(0.0, 28.0);
    let shadows = if avg < 0.42 { 18.0 } else { 8.0 };
    let highlights = if max_lum > 0.92 { -15.0 } else { 0.0 };

    LightParams {
        exposure: (exposure * 10.0).round() / 10.0,
        brightness: (exposure * 12.0).round(),
        contrast: contrast.round(),
        highlights,
        shadows,
        whites: 6.0,
        blacks: -4.0,
    }
}

/// Computes automatic Gray-World white balance (temperature, tint).
pub fn compute_auto_white_balance(img: &DynamicImage) -> (f32, f32) {
    let thumb = img.thumbnail(128, 128).to_rgb8();
    let mut sr = 0.0f64;
    let mut sg = 0.0f64;
    let mut sb = 0.0f64;
    let count = thumb.pixels().len().max(1) as f64;

    for p in thumb.pixels() {
        sr += f64::from(p[0]);
        sg += f64::from(p[1]);
        sb += f64::from(p[2]);
    }
    let avg_r = (sr / count).max(1.0);
    let avg_g = (sg / count).max(1.0);
    let avg_b = (sb / count).max(1.0);
    let gray = (avg_r + avg_g + avg_b) / 3.0;

    let temp = (((gray / avg_r) - (gray / avg_b)) * 45.0) as f32;
    let tint = ((gray - avg_g) / 255.0 * 90.0) as f32;
    (
        temp.clamp(-60.0, 60.0).round(),
        tint.clamp(-60.0, 60.0).round(),
    )
}

pub fn batch_export_edited_sync<F>(
    db: &crate::library::db::LibraryDb,
    photo_ids: &[i64],
    params: &EditParams,
    dest_dir: &Path,
    options: &ExportOptions,
    on_progress: F,
) -> AppResult<usize>
where
    F: Fn(usize, usize) + Send + Sync,
{
    use std::collections::HashSet;
    use std::sync::atomic::{AtomicUsize, Ordering};
    use std::sync::Mutex;

    fs::create_dir_all(dest_dir)?;
    let ext = match options.format {
        ExportFormat::Jpeg => "jpg",
        ExportFormat::Png => "png",
        ExportFormat::Webp => "webp",
    };

    let records: Vec<_> = photo_ids
        .iter()
        .filter_map(|id| db.get_photo_path_record(*id).ok())
        .collect();
    let total = records.len();
    let done = AtomicUsize::new(0);
    // [OPTIMASI-#1] Reservasi nama tujuan unik agar batch paralel tidak menimpa file bernama stem identik.
    let reserved_names: Mutex<HashSet<PathBuf>> = Mutex::new(HashSet::with_capacity(total));

    let results: Vec<AppResult<()>> = records
        .par_iter()
        .map(|rec| {
            let decoded = crate::library::thumbnail::decode_image_flex(&rec.path)?;
            let oriented =
                crate::library::thumbnail::apply_exif_orientation(decoded, rec.orientation);
            let rendered = apply_edit_pipeline(&oriented, params);
            let stem = rec
                .path
                .file_stem()
                .and_then(|s| s.to_str())
                .unwrap_or("photo");
            let base_name = format!("{stem}_edited.{ext}");
            let dest_path = {
                let mut guard = reserved_names
                    .lock()
                    .map_err(|e| AppError::Internal(format!("Mutex lock failed: {e}")))?;
                let mut candidate = unique_dest_path_in_dir(dest_dir, &base_name);
                let mut seq = 1usize;
                while guard.contains(&candidate) || candidate.exists() {
                    candidate = dest_dir.join(format!("{stem}_edited ({seq}).{ext}"));
                    seq += 1;
                }
                guard.insert(candidate.clone());
                candidate
            };
            export_image_with_options(&rendered, &dest_path, options)?;
            let cur = done.fetch_add(1, Ordering::Relaxed) + 1;
            on_progress(cur, total);
            Ok(())
        })
        .collect();

    let mut count = 0usize;
    for res in results {
        res?;
        count += 1;
    }
    Ok(count)
}
