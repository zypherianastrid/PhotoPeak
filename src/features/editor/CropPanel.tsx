import { Button, Divider, SegmentedControl, Slider, Switch } from "../../components/ui";
import { cx, onActivateKey } from "../../components/ui/utils/keyboard";
import { useEditorStore } from "../../stores/editorStore";
import type { AspectPreset, CropGridMode } from "./editTypes";
import styles from "./EditorPanels.module.css";

interface CropPanelProps {
  imageWidth: number;
  imageHeight: number;
}

const ASPECT_OPTIONS: ReadonlyArray<{ id: AspectPreset; label: string; ratio: number | null }> = [
  { id: "free", label: "Bebas", ratio: null },
  { id: "original", label: "Asli", ratio: null },
  { id: "1:1", label: "1:1", ratio: 1 },
  { id: "4:3", label: "4:3", ratio: 4 / 3 },
  { id: "3:2", label: "3:2", ratio: 3 / 2 },
  { id: "16:9", label: "16:9", ratio: 16 / 9 },
  { id: "9:16", label: "9:16", ratio: 9 / 16 },
  { id: "custom", label: "Kustom", ratio: null },
];

export function CropPanel({ imageWidth, imageHeight }: CropPanelProps) {
  const present = useEditorStore((s) => s.present);
  const cropAspect = useEditorStore((s) => s.cropAspect);
  const cropLockRatio = useEditorStore((s) => s.cropLockRatio);
  const cropGrid = useEditorStore((s) => s.cropGrid);

  const commitParams = useEditorStore((s) => s.commitParams);
  const resetSection = useEditorStore((s) => s.resetSection);
  const setCropAspect = useEditorStore((s) => s.setCropAspect);
  const setCropLockRatio = useEditorStore((s) => s.setCropLockRatio);
  const setCropGrid = useEditorStore((s) => s.setCropGrid);

  const applyAspectPreset = (opt: (typeof ASPECT_OPTIONS)[number]) => {
    setCropAspect(opt.id);
    if (opt.id === "free" || opt.id === "custom") {
      setCropLockRatio(false);
      return;
    }
    setCropLockRatio(true);
    const imgAspect = imageWidth / Math.max(1, imageHeight);
    const targetRatio = opt.id === "original" ? imgAspect : (opt.ratio ?? imgAspect);

    let width = 1;
    let height = imgAspect / targetRatio;
    if (height > 1) {
      height = 1;
      width = targetRatio / imgAspect;
    }
    const x = (1 - width) / 2;
    const y = (1 - height) / 2;
    commitParams((p) => ({ ...p, crop: { ...p.crop, rect: { x, y, width, height } } }));
  };

  return (
    <div className={styles.panel}>
      <div className={styles.sectionTitle}>Rasio potong</div>
      <div className={styles.ratioGrid} role="radiogroup" aria-label="Preset rasio potong">
        {ASPECT_OPTIONS.map((opt) => {
          const active = cropAspect === opt.id;
          return (
            <div
              key={opt.id}
              role="radio"
              tabIndex={0}
              aria-checked={active}
              data-testid={`crop-ratio-${opt.id}`}
              className={cx(styles.ratioBtn, active && styles.ratioBtnActive)}
              onClick={() => applyAspectPreset(opt)}
              onKeyDown={onActivateKey(() => applyAspectPreset(opt))}
            >
              {opt.label}
            </div>
          );
        })}
      </div>

      <Switch
        checked={cropLockRatio}
        onCheckedChange={setCropLockRatio}
        label="Kunci rasio aspek"
      />

      <Divider />

      <div className={styles.sectionTitle}>Panduan kisi</div>
      <SegmentedControl<CropGridMode>
        value={cropGrid}
        onValueChange={setCropGrid}
        ariaLabel="Panduan kisi potong"
        options={[
          { value: "thirds", label: "1/3" },
          { value: "golden", label: "Golden" },
          { value: "none", label: "Kosong" },
        ]}
      />

      <Divider />

      <Slider
        label="Luruskan"
        value={present.crop.straightenDeg}
        defaultValue={0}
        min={-45}
        max={45}
        step={0.5}
        origin="center"
        formatValue={(v) => `${v > 0 ? "+" : ""}${v.toFixed(1)}°`}
        onValueChange={(deg) =>
          commitParams((p) => ({ ...p, crop: { ...p.crop, straightenDeg: deg } }))
        }
      />

      <div className={styles.btnRow}>
        <Button
          variant="secondary"
          icon="rotate-ccw"
          size="sm"
          onClick={() =>
            commitParams((p) => ({
              ...p,
              crop: { ...p.crop, rotateQuarterTurns: (p.crop.rotateQuarterTurns + 3) % 4 },
            }))
          }
        >
          Putar 90° kiri
        </Button>
        <Button
          variant="secondary"
          icon="rotate-cw"
          size="sm"
          testId="crop-rotate-cw"
          onClick={() =>
            commitParams((p) => ({
              ...p,
              crop: { ...p.crop, rotateQuarterTurns: (p.crop.rotateQuarterTurns + 1) % 4 },
            }))
          }
        >
          Putar 90° kanan
        </Button>
      </div>

      <div className={styles.btnRow}>
        <Button
          variant="secondary"
          icon="compare"
          size="sm"
          onClick={() => commitParams((p) => ({ ...p, crop: { ...p.crop, flipH: !p.crop.flipH } }))}
        >
          Balik H
        </Button>
        <Button
          variant="secondary"
          icon="compare"
          size="sm"
          onClick={() => commitParams((p) => ({ ...p, crop: { ...p.crop, flipV: !p.crop.flipV } }))}
        >
          Balik V
        </Button>
      </div>

      <Button variant="ghost" size="sm" onClick={() => resetSection("crop")}>
        Atur ulang potong & rotasi
      </Button>
    </div>
  );
}
