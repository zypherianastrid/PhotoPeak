use serde::{Deserialize, Serialize};

#[derive(Debug, Clone, Copy, Serialize, Deserialize, PartialEq)]
#[serde(rename_all = "camelCase")]
pub struct CropRect {
    pub x: f32,
    pub y: f32,
    pub width: f32,
    pub height: f32,
}

impl Default for CropRect {
    fn default() -> Self {
        Self {
            x: 0.0,
            y: 0.0,
            width: 1.0,
            height: 1.0,
        }
    }
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq)]
#[serde(rename_all = "camelCase")]
pub struct CropParams {
    pub rect: CropRect,
    pub straighten_deg: f32,
    pub rotate_quarter_turns: i32,
    pub flip_h: bool,
    pub flip_v: bool,
}

impl Default for CropParams {
    fn default() -> Self {
        Self {
            rect: CropRect::default(),
            straighten_deg: 0.0,
            rotate_quarter_turns: 0,
            flip_h: false,
            flip_v: false,
        }
    }
}

#[derive(Debug, Clone, Default, Serialize, Deserialize, PartialEq)]
#[serde(rename_all = "camelCase")]
pub struct LightParams {
    pub exposure: f32,
    pub brightness: f32,
    pub contrast: f32,
    pub highlights: f32,
    pub shadows: f32,
    pub whites: f32,
    pub blacks: f32,
}

#[derive(Debug, Clone, Copy, Default, Serialize, Deserialize, PartialEq)]
#[serde(rename_all = "camelCase")]
pub struct HslShift {
    pub hue: f32,
    pub saturation: f32,
    pub luminance: f32,
}

#[derive(Debug, Clone, Copy, Serialize, Deserialize, PartialEq)]
#[serde(rename_all = "camelCase")]
pub struct CurvePoint {
    pub x: f32,
    pub y: f32,
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq)]
#[serde(rename_all = "camelCase")]
pub struct ToneCurveParams {
    pub rgb: Vec<CurvePoint>,
    pub red: Vec<CurvePoint>,
    pub green: Vec<CurvePoint>,
    pub blue: Vec<CurvePoint>,
}

impl Default for ToneCurveParams {
    fn default() -> Self {
        let identity = vec![CurvePoint { x: 0.0, y: 0.0 }, CurvePoint { x: 1.0, y: 1.0 }];
        Self {
            rgb: identity.clone(),
            red: identity.clone(),
            green: identity.clone(),
            blue: identity,
        }
    }
}

#[derive(Debug, Clone, Default, Serialize, Deserialize, PartialEq)]
#[serde(rename_all = "camelCase")]
pub struct ColorParams {
    pub saturation: f32,
    pub vibrance: f32,
    pub temperature: f32,
    pub tint: f32,
    /// 8 HSL bands: Red, Orange, Yellow, Green, Aqua, Blue, Purple, Magenta
    pub hsl: [HslShift; 8],
    pub tone_curve: ToneCurveParams,
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq)]
#[serde(rename_all = "camelCase")]
pub struct DetailParams {
    pub clarity: f32,
    pub sharpen: f32,
    pub noise_reduction: f32,
    pub dehaze: f32,
    pub vignette_amount: f32,
    pub vignette_midpoint: f32,
    pub vignette_feather: f32,
    pub grain: f32,
}

impl Default for DetailParams {
    fn default() -> Self {
        Self {
            clarity: 0.0,
            sharpen: 0.0,
            noise_reduction: 0.0,
            dehaze: 0.0,
            vignette_amount: 0.0,
            vignette_midpoint: 50.0,
            vignette_feather: 50.0,
            grain: 0.0,
        }
    }
}

#[derive(Debug, Clone, Copy, Default, Serialize, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase")]
pub enum FilterId {
    #[default]
    None,
    Vivid,
    Warm,
    Cool,
    Bw,
    HighContrastBw,
    Sepia,
    Film,
    Fade,
    Noir,
    Matte,
    GoldenHour,
    Arctic,
    Emerald,
    Vintage,
    Cinema,
    Pastel,
    Dramatic,
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq)]
#[serde(rename_all = "camelCase")]
pub struct FilterParams {
    pub id: FilterId,
    pub intensity: f32,
}

impl Default for FilterParams {
    fn default() -> Self {
        Self {
            id: FilterId::None,
            intensity: 100.0,
        }
    }
}

#[derive(Debug, Clone, Default, Serialize, Deserialize, PartialEq)]
#[serde(rename_all = "camelCase")]
pub struct EditParams {
    pub crop: CropParams,
    pub light: LightParams,
    pub color: ColorParams,
    pub detail: DetailParams,
    pub filter: FilterParams,
    #[serde(default)]
    pub markup: Vec<MarkupLayer>,
    #[serde(default)]
    pub retouch: Vec<RetouchOp>,
    #[serde(default)]
    pub resize: ResizeParams,
}

#[derive(Debug, Clone, Copy, Serialize, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase")]
pub enum MarkupKind {
    Pen,
    Highlighter,
    Line,
    Arrow,
    Rect,
    Ellipse,
    Text,
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq)]
#[serde(rename_all = "camelCase")]
pub struct MarkupLayer {
    pub id: String,
    pub kind: MarkupKind,
    pub color: String,
    pub stroke_width: f32,
    pub opacity: f32,
    pub x: f32,
    pub y: f32,
    pub width: f32,
    pub height: f32,
    pub points: Vec<CurvePoint>,
    pub text: Option<String>,
    pub font_size: Option<f32>,
}

#[derive(Debug, Clone, Copy, Serialize, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase")]
pub enum RetouchKind {
    RedEye,
    SpotHeal,
    Clone,
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq)]
#[serde(rename_all = "camelCase")]
pub struct RetouchOp {
    pub id: String,
    pub kind: RetouchKind,
    pub x: f32,
    pub y: f32,
    pub radius: f32,
    pub source_x: Option<f32>,
    pub source_y: Option<f32>,
}

#[derive(Debug, Clone, Copy, Default, Serialize, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase")]
pub enum ResampleMethod {
    #[default]
    Lanczos3,
    CatmullRom,
    Bilinear,
    Nearest,
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq)]
#[serde(rename_all = "camelCase")]
pub struct ResizeParams {
    pub enabled: bool,
    pub width: u32,
    pub height: u32,
    pub resample: ResampleMethod,
}

impl Default for ResizeParams {
    fn default() -> Self {
        Self {
            enabled: false,
            width: 0,
            height: 0,
            resample: ResampleMethod::Lanczos3,
        }
    }
}

#[derive(Debug, Clone, Copy, Default, Serialize, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase")]
pub enum ExportFormat {
    #[default]
    Jpeg,
    Png,
    Webp,
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq)]
#[serde(rename_all = "camelCase")]
pub struct ExportOptions {
    pub format: ExportFormat,
    pub quality: u8,
    pub preserve_exif: bool,
}

impl Default for ExportOptions {
    fn default() -> Self {
        Self {
            format: ExportFormat::Jpeg,
            quality: 92,
            preserve_exif: true,
        }
    }
}
