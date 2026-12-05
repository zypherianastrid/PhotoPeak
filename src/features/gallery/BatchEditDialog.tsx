import { useState } from "react";
import { open as openDialog } from "../../lib/ipc/dialog";
import { Button, Dialog, SegmentedControl, Slider } from "../../components/ui";
import { cx, onActivateKey } from "../../components/ui/utils/keyboard";
import { batchExportEdited } from "../../lib/ipc/imaging";
import { isTauriRuntime } from "../../lib/ipc/window";
import { useToastStore } from "../../stores/toastStore";
import {
  createDefaultEditParams,
  FILTER_PRESETS,
  type ExportFormat,
  type FilterId,
} from "../editor/editTypes";

interface BatchEditDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  selectedIds: readonly number[];
}

export function BatchEditDialog({ open, onOpenChange, selectedIds }: BatchEditDialogProps) {
  const pushToast = useToastStore((s) => s.push);
  const [filterId, setFilterId] = useState<FilterId>("none");
  const [exposure, setExposure] = useState(0);
  const [contrast, setContrast] = useState(0);
  const [saturation, setSaturation] = useState(0);
  const [format, setFormat] = useState<ExportFormat>("jpeg");
  const [quality, setQuality] = useState(90);
  const [busy, setBusy] = useState(false);

  const handleApplyAndExport = async () => {
    if (busy || selectedIds.length === 0) return;
    let dest = "D:\\Foto\\BatchEkspor";
    if (isTauriRuntime()) {
      const picked = await openDialog({
        directory: true,
        multiple: false,
        title: "Pilih folder ekspor massal",
      });
      if (typeof picked !== "string") return;
      dest = picked;
    }

    setBusy(true);
    try {
      const base = createDefaultEditParams();
      const params = {
        ...base,
        light: { ...base.light, exposure, contrast },
        color: { ...base.color, saturation },
        filter: { id: filterId, intensity: 100 },
      };

      const count = await batchExportEdited(selectedIds, params, dest, {
        format,
        quality,
        preserveExif: true,
      });
      onOpenChange(false);
      pushToast({
        title: `${count} foto selesai diproses & diekspor (${format.toUpperCase()})`,
        tone: "success",
      });
    } catch (err) {
      pushToast({
        title: err instanceof Error ? err.message : "Gagal mengekspor batch",
        tone: "danger",
      });
    } finally {
      setBusy(false);
    }
  };

  return (
    <Dialog
      open={open}
      onOpenChange={onOpenChange}
      title={`Edit massal (${selectedIds.length} foto)`}
      testId="batch-edit-dialog"
      footer={
        <>
          <Button variant="ghost" onClick={() => onOpenChange(false)}>
            Batal
          </Button>
          <Button
            variant="primary"
            testId="batch-export-confirm"
            loading={busy}
            disabled={selectedIds.length === 0}
            onClick={() => void handleApplyAndExport()}
          >
            Terapkan & Ekspor
          </Button>
        </>
      }
    >
      <div style={{ display: "flex", flexDirection: "column", gap: 14 }}>
        <div style={{ fontWeight: 600 }}>Preset Filter</div>
        <div style={{ display: "flex", flexWrap: "wrap", gap: 6 }}>
          {FILTER_PRESETS.slice(0, 8).map((p) => {
            const active = filterId === p.id;
            return (
              <div
                key={p.id}
                role="radio"
                tabIndex={0}
                aria-checked={active}
                data-testid={`batch-preset-${p.id}`}
                className={cx(active ? "active" : "")}
                style={{
                  padding: "5px 10px",
                  borderRadius: 8,
                  cursor: "pointer",
                  backgroundColor: active ? "var(--color-accent)" : "var(--color-bg-elevated)",
                  color: active ? "var(--color-accent-fg)" : "var(--color-text-secondary)",
                  fontWeight: active ? 600 : 400,
                }}
                onClick={() => setFilterId(p.id)}
                onKeyDown={onActivateKey(() => setFilterId(p.id))}
              >
                {p.label}
              </div>
            );
          })}
        </div>

        <Slider
          label="Eksposur"
          value={exposure}
          defaultValue={0}
          min={-2}
          max={2}
          step={0.1}
          origin="center"
          formatValue={(v) => `${v > 0 ? "+" : ""}${v.toFixed(1)}`}
          onValueChange={setExposure}
        />
        <Slider
          label="Kontras"
          value={contrast}
          defaultValue={0}
          min={-100}
          max={100}
          origin="center"
          onValueChange={setContrast}
        />
        <Slider
          label="Saturasi"
          value={saturation}
          defaultValue={0}
          min={-100}
          max={100}
          origin="center"
          onValueChange={setSaturation}
        />

        <div style={{ fontWeight: 600 }}>Format Ekspor</div>
        <SegmentedControl<ExportFormat>
          value={format}
          onValueChange={setFormat}
          ariaLabel="Format ekspor massal"
          options={[
            { value: "jpeg", label: "JPEG" },
            { value: "png", label: "PNG" },
            { value: "webp", label: "WebP" },
          ]}
        />
        {format !== "png" ? (
          <Slider
            label="Kualitas"
            value={quality}
            defaultValue={90}
            min={10}
            max={100}
            formatValue={(v) => `${v}%`}
            onValueChange={setQuality}
          />
        ) : null}
      </div>
    </Dialog>
  );
}
