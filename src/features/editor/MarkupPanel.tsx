import { useState } from "react";
import {
  Button,
  ColorPicker,
  Divider,
  IconButton,
  ListItem,
  Popover,
  Slider,
  TextField,
} from "../../components/ui";
import { cx, onActivateKey } from "../../components/ui/utils/keyboard";
import { useEditorStore } from "../../stores/editorStore";
import type { MarkupLayer, MarkupTool } from "./editTypes";
import styles from "./EditorPanels.module.css";

const MARKUP_TOOLS: ReadonlyArray<{ id: MarkupTool; label: string }> = [
  { id: "select", label: "Pilih/Geser" },
  { id: "pen", label: "Pena" },
  { id: "highlighter", label: "Stabilo" },
  { id: "eraser", label: "Hapus" },
  { id: "line", label: "Garis" },
  { id: "arrow", label: "Panah" },
  { id: "rect", label: "Persegi" },
  { id: "ellipse", label: "Elips" },
  { id: "text", label: "Teks" },
];

export function MarkupPanel() {
  const present = useEditorStore((s) => s.present);
  const markupTool = useEditorStore((s) => s.markupTool);
  const markupColor = useEditorStore((s) => s.markupColor);
  const markupStrokeWidth = useEditorStore((s) => s.markupStrokeWidth);
  const markupFontSize = useEditorStore((s) => s.markupFontSize);
  const selectedMarkupId = useEditorStore((s) => s.selectedMarkupId);

  const setMarkupTool = useEditorStore((s) => s.setMarkupTool);
  const setMarkupColor = useEditorStore((s) => s.setMarkupColor);
  const setMarkupStrokeWidth = useEditorStore((s) => s.setMarkupStrokeWidth);
  const setMarkupFontSize = useEditorStore((s) => s.setMarkupFontSize);
  const setSelectedMarkupId = useEditorStore((s) => s.setSelectedMarkupId);
  const commitParams = useEditorStore((s) => s.commitParams);
  const resetSection = useEditorStore((s) => s.resetSection);

  const [textDraft, setTextDraft] = useState("Catatan");

  const addTextLayer = () => {
    const clean = textDraft.trim();
    if (!clean) return;
    const id = `mk-${Date.now()}`;
    const layer: MarkupLayer = {
      id,
      kind: "text",
      color: markupColor,
      strokeWidth: markupStrokeWidth,
      opacity: 1,
      x: 0.35,
      y: 0.45,
      width: 0.25,
      height: 0.08,
      points: [],
      text: clean,
      fontSize: markupFontSize,
    };
    commitParams((p) => ({ ...p, markup: [...p.markup, layer] }));
    setSelectedMarkupId(id);
  };

  const selectedLayer = present.markup.find((l) => l.id === selectedMarkupId) ?? null;

  return (
    <div className={styles.panel} data-testid="markup-panel">
      <div className={styles.sectionTitle}>Alat Markup</div>
      <div className={styles.ratioGrid} style={{ gridTemplateColumns: "repeat(3, 1fr)" }}>
        {MARKUP_TOOLS.map((t) => {
          const active = markupTool === t.id;
          return (
            <div
              key={t.id}
              role="radio"
              tabIndex={0}
              aria-checked={active}
              data-testid={`markup-tool-${t.id}`}
              className={cx(styles.ratioBtn, active && styles.ratioBtnActive)}
              onClick={() => setMarkupTool(t.id)}
              onKeyDown={onActivateKey(() => setMarkupTool(t.id))}
            >
              {t.label}
            </div>
          );
        })}
      </div>

      <div
        className={styles.btnRow}
        style={{ alignItems: "center", justifyContent: "space-between" }}
      >
        <span>Warna</span>
        <Popover
          align="right"
          trigger={
            <div
              role="button"
              tabIndex={0}
              aria-label="Pilih warna markup"
              style={{
                width: 28,
                height: 28,
                borderRadius: 8,
                backgroundColor: markupColor,
                border: "2px solid var(--color-border-strong)",
                cursor: "pointer",
              }}
            />
          }
          content={
            <ColorPicker
              value={markupColor}
              onValueChange={(hex) => {
                setMarkupColor(hex);
                if (selectedLayer) {
                  commitParams((p) => ({
                    ...p,
                    markup: p.markup.map((l) =>
                      l.id === selectedLayer.id ? { ...l, color: hex } : l,
                    ),
                  }));
                }
              }}
            />
          }
        />
      </div>

      <Slider
        label="Ketebalan garis"
        value={markupStrokeWidth}
        defaultValue={6}
        min={1}
        max={32}
        formatValue={(v) => `${v} px`}
        onValueChange={setMarkupStrokeWidth}
      />

      {markupTool === "text" || selectedLayer?.kind === "text" ? (
        <div className={styles.actionStack}>
          <Slider
            label="Ukuran teks"
            value={markupFontSize}
            defaultValue={28}
            min={14}
            max={72}
            formatValue={(v) => `${v} px`}
            onValueChange={(fs) => {
              setMarkupFontSize(fs);
              if (selectedLayer?.kind === "text") {
                commitParams((p) => ({
                  ...p,
                  markup: p.markup.map((l) =>
                    l.id === selectedLayer.id ? { ...l, fontSize: fs } : l,
                  ),
                }));
              }
            }}
          />
          <TextField
            value={textDraft}
            onValueChange={setTextDraft}
            placeholder="Isi teks..."
            ariaLabel="Teks anotasi"
            inputTestId="markup-text-input"
          />
          <Button
            variant="secondary"
            size="sm"
            icon="plus"
            testId="markup-add-text-btn"
            onClick={addTextLayer}
          >
            Tambahkan teks
          </Button>
        </div>
      ) : null}

      <Divider />

      <div
        className={styles.btnRow}
        style={{ justifyContent: "space-between", alignItems: "center" }}
      >
        <span className={styles.sectionTitle}>Layer ({present.markup.length})</span>
        {present.markup.length > 0 ? (
          <span
            role="button"
            tabIndex={0}
            className={styles.resetLink}
            onClick={() => resetSection("markup")}
            onKeyDown={onActivateKey(() => resetSection("markup"))}
          >
            Hapus semua
          </span>
        ) : null}
      </div>

      <div className={styles.actionStack}>
        {present.markup.map((layer) => (
          <div key={layer.id} className={styles.btnRow} style={{ alignItems: "center" }}>
            <div style={{ flex: 1, minWidth: 0 }}>
              <ListItem
                label={layer.text ?? layer.kind.toUpperCase()}
                icon="layers"
                selected={selectedMarkupId === layer.id}
                testId={`markup-layer-item-${layer.id}`}
                onSelect={() => setSelectedMarkupId(layer.id)}
              />
            </div>
            <IconButton
              icon="trash"
              size="sm"
              ariaLabel="Hapus layer"
              onClick={() =>
                commitParams((p) => ({
                  ...p,
                  markup: p.markup.filter((l) => l.id !== layer.id),
                }))
              }
            />
          </div>
        ))}
      </div>
    </div>
  );
}
