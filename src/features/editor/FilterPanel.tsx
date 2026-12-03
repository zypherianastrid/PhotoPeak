import { useEffect, useRef } from "react";
import { Slider } from "../../components/ui";
import { cx, onActivateKey } from "../../components/ui/utils/keyboard";
import { useEditorStore } from "../../stores/editorStore";
import { FILTER_PRESETS, type FilterId } from "./editTypes";
import { applyFilterColor } from "./previewRenderer";
import styles from "./EditorPanels.module.css";

interface FilterPanelProps {
  sourceImage: HTMLImageElement | null;
}

function FilterThumbnail({
  sourceImage,
  filterId,
}: {
  sourceImage: HTMLImageElement | null;
  filterId: FilterId;
}) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas || !sourceImage || sourceImage.naturalWidth === 0) return;
    const ctx = canvas.getContext("2d", { willReadFrequently: true });
    if (!ctx) return;

    const w = canvas.width;
    const h = canvas.height;
    ctx.clearRect(0, 0, w, h);
    ctx.drawImage(sourceImage, 0, 0, w, h);

    if (filterId !== "none") {
      const imgData = ctx.getImageData(0, 0, w, h);
      const d = imgData.data;
      for (let i = 0; i < d.length; i += 4) {
        const [nr, ng, nb] = applyFilterColor(
          (d[i] ?? 0) / 255,
          (d[i + 1] ?? 0) / 255,
          (d[i + 2] ?? 0) / 255,
          filterId,
          1,
        );
        d[i] = Math.round(nr * 255);
        d[i + 1] = Math.round(ng * 255);
        d[i + 2] = Math.round(nb * 255);
      }
      ctx.putImageData(imgData, 0, 0);
    }
  }, [sourceImage, filterId]);

  return (
    <canvas
      ref={canvasRef}
      width={96}
      height={72}
      style={{ width: "100%", height: "100%", display: "block" }}
    />
  );
}

export function FilterPanel({ sourceImage }: FilterPanelProps) {
  const present = useEditorStore((s) => s.present);
  const commitParams = useEditorStore((s) => s.commitParams);

  return (
    <div className={styles.panel}>
      {present.filter.id !== "none" ? (
        <Slider
          label="Intensitas filter"
          value={present.filter.intensity}
          defaultValue={100}
          min={0}
          max={100}
          formatValue={(v) => `${Math.round(v)}%`}
          onValueChange={(intensity) =>
            commitParams((p) => ({ ...p, filter: { ...p.filter, intensity } }))
          }
        />
      ) : null}

      <div className={styles.filterGrid} role="radiogroup" aria-label="Preset filter">
        {FILTER_PRESETS.map((preset) => {
          const active = present.filter.id === preset.id;
          return (
            <div
              key={preset.id}
              role="radio"
              tabIndex={0}
              aria-checked={active}
              data-testid={`filter-preset-${preset.id}`}
              className={styles.filterCard}
              onClick={() =>
                commitParams((p) => ({
                  ...p,
                  filter: { id: preset.id, intensity: p.filter.intensity || 100 },
                }))
              }
              onKeyDown={onActivateKey(() =>
                commitParams((p) => ({
                  ...p,
                  filter: { id: preset.id, intensity: p.filter.intensity || 100 },
                })),
              )}
            >
              <div className={cx(styles.filterThumb, active && styles.filterThumbActive)}>
                <FilterThumbnail sourceImage={sourceImage} filterId={preset.id} />
              </div>
              <div className={cx(styles.filterLabel, active && styles.filterLabelActive)}>
                {preset.label}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
