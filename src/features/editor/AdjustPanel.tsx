import { useState } from "react";
import { Button, Divider, Icon, Slider } from "../../components/ui";
import { cx, onActivateKey } from "../../components/ui/utils/keyboard";
import { useEditorStore } from "../../stores/editorStore";
import { HSL_BAND_LABELS, type DetailParams, type LightParams } from "./editTypes";
import { ToneCurveEditor } from "./ToneCurveEditor";
import styles from "./EditorPanels.module.css";

interface AdjustPanelProps {
  photoId: number;
  sourceImage?: HTMLImageElement | null;
}

function fmtSigned(v: number, decimals = 0): string {
  const s = decimals > 0 ? v.toFixed(decimals).replace(".", ",") : String(Math.round(v));
  return v > 0 ? `+${s}` : s;
}

export function AdjustPanel({ photoId, sourceImage }: AdjustPanelProps) {
  const present = useEditorStore((s) => s.present);
  const commitParams = useEditorStore((s) => s.commitParams);
  const beginHistoryBatch = useEditorStore((s) => s.beginHistoryBatch);
  const endHistoryBatch = useEditorStore((s) => s.endHistoryBatch);
  const resetSection = useEditorStore((s) => s.resetSection);
  const runAutoEnhance = useEditorStore((s) => s.runAutoEnhance);
  const runAutoWhiteBalance = useEditorStore((s) => s.runAutoWhiteBalance);

  const onDragStateChange = (dragging: boolean) => {
    if (dragging) beginHistoryBatch();
    else endHistoryBatch();
  };

  const [openLight, setOpenLight] = useState(true);
  const [openColor, setOpenColor] = useState(false);
  const [openDetail, setOpenDetail] = useState(false);
  const [hslBand, setHslBand] = useState(0);

  const setLight = <K extends keyof LightParams>(key: K, val: number) =>
    commitParams((p) => ({ ...p, light: { ...p.light, [key]: val } }));

  const setDetail = <K extends keyof DetailParams>(key: K, val: number) =>
    commitParams((p) => ({ ...p, detail: { ...p.detail, [key]: val } }));

  const curHsl = present.color.hsl[hslBand] ?? { hue: 0, saturation: 0, luminance: 0 };
  const setHslField = (field: "hue" | "saturation" | "luminance", val: number) => {
    commitParams((p) => {
      const nextHsl = p.color.hsl.map((band, idx) =>
        idx === hslBand ? { ...band, [field]: val } : band,
      );
      return { ...p, color: { ...p.color, hsl: nextHsl } };
    });
  };

  return (
    <div className={styles.panel}>
      <div className={styles.actionStack}>
        <Button
          variant="secondary"
          icon="sun"
          testId="editor-auto-enhance"
          onClick={() => void runAutoEnhance(photoId, sourceImage)}
        >
          Peningkatan otomatis
        </Button>
        <Button
          variant="ghost"
          icon="wand"
          size="sm"
          testId="editor-auto-wb"
          onClick={() => void runAutoWhiteBalance(photoId, sourceImage)}
        >
          White Balance otomatis
        </Button>
      </div>

      <div>
        <div className={cx(styles.sectionHeader, styles.sectionHeaderFirst)}>
          <div
            role="button"
            tabIndex={0}
            data-testid="adj-section-light"
            aria-expanded={openLight}
            style={{ display: "flex", alignItems: "center", gap: 6, flex: 1, cursor: "pointer" }}
            onClick={() => setOpenLight((o) => !o)}
            onKeyDown={onActivateKey(() => setOpenLight((o) => !o))}
          >
            <span className={styles.sectionTitle}>Cahaya</span>
            <Icon name={openLight ? "chevron-up" : "chevron-down"} size={16} />
          </div>
          <span
            role="button"
            tabIndex={0}
            className={styles.resetLink}
            onClick={() => resetSection("light")}
            onKeyDown={onActivateKey(() => resetSection("light"))}
          >
            Atur ulang
          </span>
        </div>

        {openLight ? (
          <div className={styles.sliders}>
            <Slider
              label="Eksposur"
              value={present.light.exposure}
              defaultValue={0}
              min={-2}
              max={2}
              step={0.1}
              origin="center"
              formatValue={(v) => fmtSigned(v, 1)}
              onDragStateChange={onDragStateChange}
              onValueChange={(v) => setLight("exposure", v)}
              testId="adj-slider-exposure"
            />
            <Slider
              label="Kecerahan"
              value={present.light.brightness}
              defaultValue={0}
              min={-100}
              max={100}
              origin="center"
              formatValue={(v) => fmtSigned(v)}
              onDragStateChange={onDragStateChange}
              onValueChange={(v) => setLight("brightness", v)}
            />
            <Slider
              label="Kontras"
              value={present.light.contrast}
              defaultValue={0}
              min={-100}
              max={100}
              origin="center"
              formatValue={(v) => fmtSigned(v)}
              onDragStateChange={onDragStateChange}
              onValueChange={(v) => setLight("contrast", v)}
            />
            <Slider
              label="Sorotan"
              value={present.light.highlights}
              defaultValue={0}
              min={-100}
              max={100}
              origin="center"
              formatValue={(v) => fmtSigned(v)}
              onDragStateChange={onDragStateChange}
              onValueChange={(v) => setLight("highlights", v)}
            />
            <Slider
              label="Bayangan"
              value={present.light.shadows}
              defaultValue={0}
              min={-100}
              max={100}
              origin="center"
              formatValue={(v) => fmtSigned(v)}
              onDragStateChange={onDragStateChange}
              onValueChange={(v) => setLight("shadows", v)}
            />
            <Slider
              label="Putih"
              value={present.light.whites}
              defaultValue={0}
              min={-100}
              max={100}
              origin="center"
              formatValue={(v) => fmtSigned(v)}
              onDragStateChange={onDragStateChange}
              onValueChange={(v) => setLight("whites", v)}
            />
            <Slider
              label="Hitam"
              value={present.light.blacks}
              defaultValue={0}
              min={-100}
              max={100}
              origin="center"
              formatValue={(v) => fmtSigned(v)}
              onDragStateChange={onDragStateChange}
              onValueChange={(v) => setLight("blacks", v)}
            />
          </div>
        ) : null}
      </div>

      <div>
        <div className={styles.sectionHeader}>
          <div
            role="button"
            tabIndex={0}
            data-testid="adj-section-color"
            aria-expanded={openColor}
            style={{ display: "flex", alignItems: "center", gap: 6, flex: 1, cursor: "pointer" }}
            onClick={() => setOpenColor((o) => !o)}
            onKeyDown={onActivateKey(() => setOpenColor((o) => !o))}
          >
            <span className={styles.sectionTitle}>Warna</span>
            <Icon name={openColor ? "chevron-up" : "chevron-down"} size={16} />
          </div>
          <span
            role="button"
            tabIndex={0}
            className={styles.resetLink}
            onClick={() => resetSection("color")}
            onKeyDown={onActivateKey(() => resetSection("color"))}
          >
            Atur ulang
          </span>
        </div>

        {openColor ? (
          <div className={styles.sliders}>
            <Slider
              label="Saturasi"
              value={present.color.saturation}
              defaultValue={0}
              min={-100}
              max={100}
              origin="center"
              formatValue={(v) => fmtSigned(v)}
              onDragStateChange={onDragStateChange}
              onValueChange={(v) =>
                commitParams((p) => ({ ...p, color: { ...p.color, saturation: v } }))
              }
            />
            <Slider
              label="Vibrance"
              value={present.color.vibrance}
              defaultValue={0}
              min={-100}
              max={100}
              origin="center"
              formatValue={(v) => fmtSigned(v)}
              onDragStateChange={onDragStateChange}
              onValueChange={(v) =>
                commitParams((p) => ({ ...p, color: { ...p.color, vibrance: v } }))
              }
            />
            <Slider
              label="Kehangatan"
              value={present.color.temperature}
              defaultValue={0}
              min={-100}
              max={100}
              origin="center"
              formatValue={(v) => fmtSigned(v)}
              onDragStateChange={onDragStateChange}
              onValueChange={(v) =>
                commitParams((p) => ({ ...p, color: { ...p.color, temperature: v } }))
              }
            />
            <Slider
              label="Tint"
              value={present.color.tint}
              defaultValue={0}
              min={-100}
              max={100}
              origin="center"
              formatValue={(v) => fmtSigned(v)}
              onDragStateChange={onDragStateChange}
              onValueChange={(v) => commitParams((p) => ({ ...p, color: { ...p.color, tint: v } }))}
            />

            <Divider />
            <div className={styles.sectionTitle}>HSL per warna</div>
            <div className={styles.hslBands} role="radiogroup" aria-label="Pilih kanal warna">
              {HSL_BAND_LABELS.map((label, idx) => (
                <div
                  key={label}
                  role="radio"
                  tabIndex={0}
                  aria-checked={hslBand === idx}
                  className={cx(styles.hslChip, hslBand === idx && styles.hslChipActive)}
                  onClick={() => setHslBand(idx)}
                  onKeyDown={onActivateKey(() => setHslBand(idx))}
                >
                  {label}
                </div>
              ))}
            </div>
            <Slider
              label="Hue"
              value={curHsl.hue}
              defaultValue={0}
              min={-180}
              max={180}
              origin="center"
              formatValue={(v) => `${fmtSigned(v)}°`}
              onDragStateChange={onDragStateChange}
              onValueChange={(v) => setHslField("hue", v)}
            />
            <Slider
              label="Saturasi warna"
              value={curHsl.saturation}
              defaultValue={0}
              min={-100}
              max={100}
              origin="center"
              formatValue={(v) => fmtSigned(v)}
              onDragStateChange={onDragStateChange}
              onValueChange={(v) => setHslField("saturation", v)}
            />
            <Slider
              label="Luminance"
              value={curHsl.luminance}
              defaultValue={0}
              min={-100}
              max={100}
              origin="center"
              formatValue={(v) => fmtSigned(v)}
              onDragStateChange={onDragStateChange}
              onValueChange={(v) => setHslField("luminance", v)}
            />

            <Divider />
            <div className={styles.sectionTitle}>Tone Curve</div>
            <ToneCurveEditor
              value={present.color.toneCurve}
              onChange={(toneCurve) =>
                commitParams((p) => ({ ...p, color: { ...p.color, toneCurve } }))
              }
            />
          </div>
        ) : null}
      </div>

      <div>
        <div className={styles.sectionHeader}>
          <div
            role="button"
            tabIndex={0}
            data-testid="adj-section-detail"
            aria-expanded={openDetail}
            style={{ display: "flex", alignItems: "center", gap: 6, flex: 1, cursor: "pointer" }}
            onClick={() => setOpenDetail((o) => !o)}
            onKeyDown={onActivateKey(() => setOpenDetail((o) => !o))}
          >
            <span className={styles.sectionTitle}>Detail</span>
            <Icon name={openDetail ? "chevron-up" : "chevron-down"} size={16} />
          </div>
          <span
            role="button"
            tabIndex={0}
            className={styles.resetLink}
            onClick={() => resetSection("detail")}
            onKeyDown={onActivateKey(() => resetSection("detail"))}
          >
            Atur ulang
          </span>
        </div>

        {openDetail ? (
          <div className={styles.sliders}>
            <Slider
              label="Kejernihan"
              value={present.detail.clarity}
              defaultValue={0}
              min={-100}
              max={100}
              origin="center"
              formatValue={(v) => fmtSigned(v)}
              onDragStateChange={onDragStateChange}
              onValueChange={(v) => setDetail("clarity", v)}
              testId="adj-slider-clarity"
            />
            <Slider
              label="Ketajaman"
              value={present.detail.sharpen}
              defaultValue={0}
              min={0}
              max={100}
              onDragStateChange={onDragStateChange}
              onValueChange={(v) => setDetail("sharpen", v)}
              testId="adj-slider-sharpen"
            />
            <Slider
              label="Reduksi derau"
              value={present.detail.noiseReduction}
              defaultValue={0}
              min={0}
              max={100}
              onDragStateChange={onDragStateChange}
              onValueChange={(v) => setDetail("noiseReduction", v)}
              testId="adj-slider-nr"
            />
            <Slider
              label="Dehaze"
              value={present.detail.dehaze}
              defaultValue={0}
              min={-100}
              max={100}
              origin="center"
              formatValue={(v) => fmtSigned(v)}
              onDragStateChange={onDragStateChange}
              onValueChange={(v) => setDetail("dehaze", v)}
            />
            <Slider
              label="Vignette"
              value={present.detail.vignetteAmount}
              defaultValue={0}
              min={-100}
              max={100}
              origin="center"
              formatValue={(v) => fmtSigned(v)}
              onDragStateChange={onDragStateChange}
              onValueChange={(v) => setDetail("vignetteAmount", v)}
            />
            <Slider
              label="Titik tengah Vignette"
              value={present.detail.vignetteMidpoint}
              defaultValue={50}
              min={10}
              max={90}
              onDragStateChange={onDragStateChange}
              onValueChange={(v) => setDetail("vignetteMidpoint", v)}
            />
            <Slider
              label="Feather Vignette"
              value={present.detail.vignetteFeather}
              defaultValue={50}
              min={10}
              max={100}
              onDragStateChange={onDragStateChange}
              onValueChange={(v) => setDetail("vignetteFeather", v)}
            />
            <Slider
              label="Grain"
              value={present.detail.grain}
              defaultValue={0}
              min={0}
              max={100}
              onDragStateChange={onDragStateChange}
              onValueChange={(v) => setDetail("grain", v)}
            />
          </div>
        ) : null}
      </div>
    </div>
  );
}
