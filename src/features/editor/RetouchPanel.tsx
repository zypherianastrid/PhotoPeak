import { Button, Divider, Slider } from "../../components/ui";
import { cx, onActivateKey } from "../../components/ui/utils/keyboard";
import { useEditorStore } from "../../stores/editorStore";
import type { RetouchKind } from "./editTypes";
import styles from "./EditorPanels.module.css";

const RETOUCH_TOOLS: ReadonlyArray<{ id: RetouchKind; label: string; hint: string }> = [
  { id: "spotHeal", label: "Spot Heal", hint: "Klik noda untuk meratakan dengan piksel sekitar." },
  { id: "clone", label: "Clone", hint: "Alt+Klik untuk pilih sumber, lalu klik area target." },
  { id: "redEye", label: "Red-Eye", hint: "Klik bagian mata merah untuk menormalkan warna." },
];

export function RetouchPanel() {
  const present = useEditorStore((s) => s.present);
  const retouchTool = useEditorStore((s) => s.retouchTool);
  const retouchRadius = useEditorStore((s) => s.retouchRadius);
  const cloneSource = useEditorStore((s) => s.cloneSource);
  const setRetouchTool = useEditorStore((s) => s.setRetouchTool);
  const setRetouchRadius = useEditorStore((s) => s.setRetouchRadius);
  const setCloneSource = useEditorStore((s) => s.setCloneSource);
  const resetSection = useEditorStore((s) => s.resetSection);

  const activeDef = RETOUCH_TOOLS.find((t) => t.id === retouchTool);

  return (
    <div className={styles.panel} data-testid="retouch-panel">
      <div className={styles.sectionTitle}>Alat Retouch</div>
      <div className={styles.ratioGrid} style={{ gridTemplateColumns: "repeat(3, 1fr)" }}>
        {RETOUCH_TOOLS.map((tool) => {
          const active = retouchTool === tool.id;
          return (
            <div
              key={tool.id}
              role="radio"
              tabIndex={0}
              aria-checked={active}
              data-testid={`retouch-tool-${tool.id}`}
              className={cx(styles.ratioBtn, active && styles.ratioBtnActive)}
              onClick={() => setRetouchTool(tool.id)}
              onKeyDown={onActivateKey(() => setRetouchTool(tool.id))}
            >
              {tool.label}
            </div>
          );
        })}
      </div>

      {activeDef ? (
        <div style={{ color: "var(--color-text-muted)", fontSize: "var(--font-size-sm)" }}>
          {activeDef.hint}
        </div>
      ) : null}

      {retouchTool === "clone" ? (
        <div
          className={styles.btnRow}
          style={{ justifyContent: "space-between", alignItems: "center" }}
        >
          <span style={{ color: "var(--color-text-secondary)", fontSize: "var(--font-size-sm)" }}>
            {cloneSource
              ? `Sumber: ${Math.round(cloneSource.x * 100)}%, ${Math.round(cloneSource.y * 100)}%`
              : "Sumber: belum dipilih"}
          </span>
          {cloneSource ? (
            <Button variant="ghost" size="sm" onClick={() => setCloneSource(null)}>
              Hapus sumber
            </Button>
          ) : null}
        </div>
      ) : null}

      <Slider
        label="Ukuran kuas"
        value={Math.round(retouchRadius * 100)}
        defaultValue={4}
        min={1}
        max={15}
        formatValue={(v) => `${v}%`}
        onValueChange={(v) => setRetouchRadius(v / 100)}
      />

      <Divider />

      <div
        className={styles.btnRow}
        style={{ justifyContent: "space-between", alignItems: "center" }}
      >
        <span data-testid="retouch-ops-count">Sentuhan aktif: {present.retouch.length}</span>
        <Button
          variant="ghost"
          size="sm"
          disabled={present.retouch.length === 0}
          onClick={() => resetSection("retouch")}
        >
          Reset retouch
        </Button>
      </div>
    </div>
  );
}
