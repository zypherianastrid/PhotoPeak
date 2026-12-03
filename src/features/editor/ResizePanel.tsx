import { useState } from "react";
import {
  Button,
  Divider,
  NumberField,
  SegmentedControl,
  Select,
  Switch,
} from "../../components/ui";
import { useEditorStore } from "../../stores/editorStore";
import type { ResampleMethod } from "./editTypes";
import styles from "./EditorPanels.module.css";

interface ResizePanelProps {
  sourceWidth: number;
  sourceHeight: number;
}

export function ResizePanel({ sourceWidth, sourceHeight }: ResizePanelProps) {
  const present = useEditorStore((s) => s.present);
  const commitParams = useEditorStore((s) => s.commitParams);
  const resetSection = useEditorStore((s) => s.resetSection);

  const [unit, setUnit] = useState<"px" | "pct">("px");
  const [lockRatio, setLockRatio] = useState(true);

  const baseW = Math.max(1, sourceWidth);
  const baseH = Math.max(1, sourceHeight);
  const curW = present.resize.width > 0 ? present.resize.width : baseW;
  const curH = present.resize.height > 0 ? present.resize.height : baseH;
  const ratio = baseW / baseH;

  const toggleEnabled = (enabled: boolean) => {
    commitParams((p) => ({
      ...p,
      resize: {
        ...p.resize,
        enabled,
        width: p.resize.width > 0 ? p.resize.width : baseW,
        height: p.resize.height > 0 ? p.resize.height : baseH,
      },
    }));
  };

  const setWidth = (raw: number) => {
    const nextW = unit === "pct" ? Math.max(1, Math.round((baseW * raw) / 100)) : Math.max(1, raw);
    const nextH = lockRatio ? Math.max(1, Math.round(nextW / ratio)) : curH;
    commitParams((p) => ({
      ...p,
      resize: { ...p.resize, enabled: true, width: nextW, height: nextH },
    }));
  };

  const setHeight = (raw: number) => {
    const nextH = unit === "pct" ? Math.max(1, Math.round((baseH * raw) / 100)) : Math.max(1, raw);
    const nextW = lockRatio ? Math.max(1, Math.round(nextH * ratio)) : curW;
    commitParams((p) => ({
      ...p,
      resize: { ...p.resize, enabled: true, width: nextW, height: nextH },
    }));
  };

  const displayW = unit === "pct" ? Math.round((curW / baseW) * 100) : curW;
  const displayH = unit === "pct" ? Math.round((curH / baseH) * 100) : curH;

  return (
    <div className={styles.panel} data-testid="resize-panel">
      <Switch
        checked={present.resize.enabled}
        onCheckedChange={toggleEnabled}
        label="Aktifkan ubah ukuran saat ekspor"
        testId="resize-enable-switch"
      />

      <SegmentedControl<"px" | "pct">
        value={unit}
        onValueChange={setUnit}
        ariaLabel="Satuan ukuran"
        options={[
          { value: "px", label: "Piksel (px)" },
          { value: "pct", label: "Persen (%)" },
        ]}
      />

      <div
        className={styles.btnRow}
        style={{ justifyContent: "space-between", alignItems: "center" }}
      >
        <span>Lebar</span>
        <NumberField
          value={displayW}
          min={1}
          max={unit === "pct" ? 400 : 16000}
          step={unit === "pct" ? 5 : 10}
          suffix={unit === "pct" ? "%" : "px"}
          ariaLabel="Lebar output"
          decTestId="resize-width-dec"
          incTestId="resize-width-inc"
          onValueChange={setWidth}
        />
      </div>

      <div
        className={styles.btnRow}
        style={{ justifyContent: "space-between", alignItems: "center" }}
      >
        <span>Tinggi</span>
        <NumberField
          value={displayH}
          min={1}
          max={unit === "pct" ? 400 : 16000}
          step={unit === "pct" ? 5 : 10}
          suffix={unit === "pct" ? "%" : "px"}
          ariaLabel="Tinggi output"
          onValueChange={setHeight}
        />
      </div>

      <Switch checked={lockRatio} onCheckedChange={setLockRatio} label="Kunci rasio aspek" />

      <Divider />

      <div className={styles.sectionTitle}>Algoritma Resampling</div>
      <Select<ResampleMethod>
        value={present.resize.resample}
        onValueChange={(resample) =>
          commitParams((p) => ({ ...p, resize: { ...p.resize, resample } }))
        }
        ariaLabel="Algoritma resampling"
        options={[
          { value: "lanczos3", label: "Lanczos3 (Tajam)" },
          { value: "catmullRom", label: "Catmull-Rom" },
          { value: "bilinear", label: "Bilinear (Cepat)" },
          { value: "nearest", label: "Nearest Neighbor" },
        ]}
      />

      <div
        data-testid="resize-output-summary"
        style={{ color: "var(--color-text-muted)", fontSize: "var(--font-size-sm)" }}
      >
        Ukuran output: {curW} × {curH} px
      </div>

      <Button variant="ghost" size="sm" onClick={() => resetSection("resize")}>
        Kembalikan ukuran asli
      </Button>
    </div>
  );
}
