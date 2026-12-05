import { writeFile } from "@tauri-apps/plugin-fs";
import { useCallback, useEffect, useRef, useState } from "react";
import { Button, Icon, IconButton, Select, Slider, ToggleButton } from "../../components/ui";
import { cx, onActivateKey } from "../../components/ui/utils/keyboard";
import { save as saveDialog } from "../../lib/ipc/dialog";
import type { PhotoItem } from "../../lib/ipc/library";
import { makeVideoPosterDataUri } from "../../lib/ipc/mediaTypes";
import { isTauriRuntime } from "../../lib/ipc/window";
import { useToastStore } from "../../stores/toastStore";
import { formatBytes, formatShortDate } from "./formatters";
import styles from "./VideoPlayer.module.css";

interface VideoPlayerProps {
  photo: PhotoItem;
  src: string;
  fullscreen: boolean;
  canPrev?: boolean;
  canNext?: boolean;
  onPrev?: () => void;
  onNext?: () => void;
  onToggleFavorite?: () => void;
  infoOpen?: boolean;
  onToggleInfo?: () => void;
  onBack: () => void;
  onOpenExternal: () => void;
  onToggleFullscreen: () => void;
}

const SPEED_OPTIONS = [
  { value: "0.25", label: "0.25×" },
  { value: "0.5", label: "0.5×" },
  { value: "1", label: "1×" },
  { value: "1.25", label: "1.25×" },
  { value: "1.5", label: "1.5×" },
  { value: "2", label: "2×" },
  { value: "4", label: "4×" },
] as const;

function formatTimecode(sec: number): string {
  if (!Number.isFinite(sec) || sec < 0) return "00:00.0";
  const mins = Math.floor(sec / 60);
  const rem = sec % 60;
  const whole = Math.floor(rem);
  const tenths = Math.floor((rem - whole) * 10);
  return `${String(mins).padStart(2, "0")}:${String(whole).padStart(2, "0")}.${tenths}`;
}

export function VideoPlayer({
  photo,
  src,
  fullscreen,
  canPrev = false,
  canNext = false,
  onPrev,
  onNext,
  onToggleFavorite,
  infoOpen = false,
  onToggleInfo,
  onBack,
  onOpenExternal,
  onToggleFullscreen,
}: VideoPlayerProps) {
  const pushToast = useToastStore((s) => s.push);
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const stageRef = useRef<HTMLDivElement | null>(null);
  const audioCtxRef = useRef<AudioContext | null>(null);
  const gainNodeRef = useRef<GainNode | null>(null);

  const [stageSize, setStageSize] = useState<{ width: number; height: number }>({
    width: 0,
    height: 0,
  });
  const [videoSize, setVideoSize] = useState<{ width: number; height: number }>({
    width: 0,
    height: 0,
  });

  const [playing, setPlaying] = useState(false);
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(0);
  const [volume, setVolume] = useState(100);
  const [muted, setMuted] = useState(false);
  const [playbackRate, setPlaybackRate] = useState("1");
  const [loopVideo, setLoopVideo] = useState(false);

  const [advancedMode, setAdvancedMode] = useState(false);
  const [abStart, setAbStart] = useState<number | null>(null);
  const [abEnd, setAbEnd] = useState<number | null>(null);
  const [abEnabled, setAbEnabled] = useState(false);
  const [audioBoost, setAudioBoost] = useState(100);

  const [brightness, setBrightness] = useState(100);
  const [contrast, setContrast] = useState(100);
  const [saturation, setSaturation] = useState(100);
  const [rotationDeg, setRotationDeg] = useState(0);
  const [flipH, setFlipH] = useState(false);
  const [fillMode, setFillMode] = useState(false);
  const [codecError, setCodecError] = useState(false);

  const poster = makeVideoPosterDataUri(photo.extension);

  // Reset per-video state when switching items
  useEffect(() => {
    setPlaying(false);
    setCurrentTime(0);
    setDuration(0);
    setVideoSize({ width: 0, height: 0 });
    setAbStart(null);
    setAbEnd(null);
    setAbEnabled(false);
    setCodecError(false);
  }, [photo.id]);

  // Measure stage dimensions so 90/270deg rotated video fits without clipping
  useEffect(() => {
    const el = stageRef.current;
    if (!el || typeof ResizeObserver === "undefined") return;
    const ro = new ResizeObserver((entries) => {
      const rect = entries[0]?.contentRect;
      if (rect) {
        setStageSize({ width: rect.width, height: rect.height });
      }
    });
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  // Frame-accurate A-B Loop enforcement via requestAnimationFrame
  useEffect(() => {
    if (!playing || !abEnabled || abStart === null || abEnd === null || abEnd <= abStart) {
      return;
    }
    let rafId = 0;
    const tick = () => {
      const v = videoRef.current;
      if (v && !v.paused) {
        const t = v.currentTime;
        setCurrentTime(t);
        if (t >= abEnd) {
          v.currentTime = abStart;
          setCurrentTime(abStart);
        }
      }
      rafId = window.requestAnimationFrame(tick);
    };
    rafId = window.requestAnimationFrame(tick);
    return () => window.cancelAnimationFrame(rafId);
  }, [playing, abEnabled, abStart, abEnd]);

  // Sync playback rate & loop to <video>
  useEffect(() => {
    const v = videoRef.current;
    if (!v) return;
    v.playbackRate = Number(playbackRate) || 1;
    v.loop = loopVideo;
  }, [playbackRate, loopVideo]);

  // Sync volume & Web Audio GainNode boost
  useEffect(() => {
    const v = videoRef.current;
    if (!v) return;
    v.muted = muted;
    v.volume = Math.min(1, Math.max(0, volume / 100));
    if (gainNodeRef.current) {
      gainNodeRef.current.gain.value = muted ? 0 : audioBoost / 100;
    }
  }, [volume, muted, audioBoost]);

  const ensureAudioBoostGraph = useCallback(() => {
    const v = videoRef.current;
    if (!v || audioCtxRef.current || typeof AudioContext === "undefined") return;
    try {
      const ctx = new AudioContext();
      const source = ctx.createMediaElementSource(v);
      const gain = ctx.createGain();
      gain.gain.value = muted ? 0 : audioBoost / 100;
      source.connect(gain);
      gain.connect(ctx.destination);
      audioCtxRef.current = ctx;
      gainNodeRef.current = gain;
    } catch {
      // Ignore if MediaElementSource cannot attach in headless environment
    }
  }, [audioBoost, muted]);

  const togglePlay = useCallback(() => {
    const v = videoRef.current;
    if (!v) return;
    if (audioBoost > 100) {
      ensureAudioBoostGraph();
    }
    if (audioCtxRef.current?.state === "suspended") {
      void audioCtxRef.current.resume();
    }
    if (v.paused) {
      void v.play().catch(() => {
        setPlaying(false);
      });
    } else {
      v.pause();
    }
  }, [audioBoost, ensureAudioBoostGraph]);

  const seekTo = useCallback((nextTime: number) => {
    const v = videoRef.current;
    if (!v) return;
    const maxD = Number.isFinite(v.duration) && v.duration > 0 ? v.duration : 0;
    const clamped = maxD > 0 ? Math.min(maxD, Math.max(0, nextTime)) : Math.max(0, nextTime);
    v.currentTime = clamped;
    setCurrentTime(clamped);
  }, []);

  const stepFrame = useCallback(
    (dir: -1 | 1) => {
      const v = videoRef.current;
      if (!v) return;
      if (!v.paused) v.pause();
      seekTo(v.currentTime + dir * (1 / 30));
    },
    [seekTo],
  );

  const setAbPoint = useCallback(
    (point: "a" | "b", time: number) => {
      if (point === "a") {
        if (abEnd !== null && time > abEnd) {
          setAbStart(abEnd);
          setAbEnd(time);
        } else {
          setAbStart(time);
        }
      } else {
        if (abStart !== null && time < abStart) {
          setAbEnd(abStart);
          setAbStart(time);
        } else {
          setAbEnd(time);
        }
        setAbEnabled(true);
      }
    },
    [abEnd, abStart],
  );

  const handleCaptureFrame = useCallback(() => {
    const v = videoRef.current;
    const vw = v && v.videoWidth > 0 ? v.videoWidth : Math.max(1, photo.width || 1280);
    const vh = v && v.videoHeight > 0 ? v.videoHeight : Math.max(1, photo.height || 720);
    const swapped = rotationDeg % 180 !== 0;
    const cw = swapped ? vh : vw;
    const ch = swapped ? vw : vh;
    const canvas = document.createElement("canvas");
    canvas.width = cw;
    canvas.height = ch;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    ctx.save();
    ctx.translate(cw / 2, ch / 2);
    if (rotationDeg !== 0) {
      ctx.rotate((rotationDeg * Math.PI) / 180);
    }
    if (flipH) {
      ctx.scale(-1, 1);
    }
    ctx.filter = `brightness(${brightness}%) contrast(${contrast}%) saturate(${saturation}%)`;
    if (v && v.readyState >= 2 && v.videoWidth > 0) {
      ctx.drawImage(v, -vw / 2, -vh / 2, vw, vh);
    } else {
      ctx.fillStyle = "#1A2438";
      ctx.fillRect(-vw / 2, -vh / 2, vw, vh);
    }
    ctx.restore();

    canvas.toBlob((blob) => {
      if (!blob) return;
      const dotIdx = photo.fileName.lastIndexOf(".");
      const stem = dotIdx > 0 ? photo.fileName.slice(0, dotIdx) : photo.fileName;
      const frameName = `${stem}_frame.png`;

      if (isTauriRuntime()) {
        void (async () => {
          try {
            const targetPath = await saveDialog({
              defaultPath: frameName,
              filters: [{ name: "PNG Image", extensions: ["png"] }],
            });
            if (!targetPath) return;
            const bytes = new Uint8Array(await blob.arrayBuffer());
            await writeFile(targetPath, bytes);
            pushToast({ title: `Frame disimpan: ${frameName}`, tone: "success" });
          } catch {
            pushToast({ title: "Gagal menyimpan frame video", tone: "danger" });
          }
        })();
        return;
      }

      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = frameName;
      a.style.display = "none";
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      window.setTimeout(() => URL.revokeObjectURL(url), 1200);
      pushToast({ title: `Frame disimpan: ${frameName}`, tone: "success" });
    }, "image/png");
  }, [
    brightness,
    contrast,
    flipH,
    photo.fileName,
    photo.height,
    photo.width,
    pushToast,
    rotationDeg,
    saturation,
  ]);

  const handleTogglePiP = useCallback(async () => {
    const v = videoRef.current;
    if (!v || !document.pictureInPictureEnabled) return;
    try {
      if (document.pictureInPictureElement) {
        await document.exitPictureInPicture();
      } else {
        await v.requestPictureInPicture();
      }
    } catch {
      pushToast({ title: "Picture-in-Picture tidak tersedia pada media ini", tone: "info" });
    }
  }, [pushToast]);

  // Keyboard controls for Video Mode
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (target?.isContentEditable) return;
      if (document.querySelector('[role="dialog"]')) return;

      if (e.key === "Escape") {
        e.preventDefault();
        onBack();
      } else if (e.key === " " || e.key.toLowerCase() === "k") {
        e.preventDefault();
        togglePlay();
      } else if (e.key === "ArrowLeft" || e.key.toLowerCase() === "j") {
        e.preventDefault();
        seekTo((videoRef.current?.currentTime ?? 0) - 5);
      } else if (e.key === "ArrowRight" || e.key.toLowerCase() === "l") {
        e.preventDefault();
        seekTo((videoRef.current?.currentTime ?? 0) + 5);
      } else if (e.key === ",") {
        e.preventDefault();
        stepFrame(-1);
      } else if (e.key === ".") {
        e.preventDefault();
        stepFrame(1);
      } else if (e.key.toLowerCase() === "m") {
        e.preventDefault();
        setMuted((m) => !m);
      } else if (e.key.toLowerCase() === "v") {
        e.preventDefault();
        setAdvancedMode((a) => !a);
      } else if (e.key === "[") {
        e.preventDefault();
        setAbPoint("a", videoRef.current?.currentTime ?? 0);
      } else if (e.key === "]") {
        e.preventDefault();
        setAbPoint("b", videoRef.current?.currentTime ?? 0);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [onBack, seekTo, setAbPoint, stepFrame, togglePlay]);

  let rotatedScale = 1;
  if (rotationDeg % 180 !== 0 && stageSize.width > 0 && stageSize.height > 0) {
    const vw = videoSize.width || photo.width || 16;
    const vh = videoSize.height || photo.height || 9;
    const baseFit = Math.min(stageSize.width / vw, stageSize.height / vh);
    const elW = vw * baseFit;
    const elH = vh * baseFit;
    if (elW > 0 && elH > 0) {
      rotatedScale = Math.min(stageSize.width / elH, stageSize.height / elW, 1);
    }
  }

  return (
    <div className={styles.playerRoot} data-testid="video-player">
      <div className={styles.topBar}>
        <div className={styles.topGroup}>
          <div
            role="button"
            tabIndex={0}
            aria-label="Kembali ke Koleksi"
            data-testid="viewer-back-btn"
            className={styles.metaPill}
            style={{ cursor: "pointer", flexDirection: "row", alignItems: "center", gap: 6 }}
            onClick={onBack}
            onKeyDown={onActivateKey(onBack)}
          >
            <Icon name="chevron-left" size={16} />
            <span className={styles.fileName}>Koleksi</span>
          </div>

          <div className={styles.metaPill}>
            <div className={styles.fileName} data-testid="viewer-filename">
              {photo.fileName}
            </div>
            <div className={styles.fileSub}>
              {formatShortDate(photo.takenAt)} · {photo.extension.toUpperCase()} ·{" "}
              {formatBytes(photo.sizeBytes)}
            </div>
          </div>
        </div>

        <div className={styles.topGroup}>
          <IconButton
            icon="chevron-left"
            ariaLabel="Media sebelumnya"
            testId="video-prev-btn"
            disabled={!canPrev}
            onClick={() => onPrev?.()}
          />
          <IconButton
            icon="chevron-right"
            ariaLabel="Media berikutnya"
            testId="video-next-btn"
            disabled={!canNext}
            onClick={() => onNext?.()}
          />
          {onToggleFavorite ? (
            <IconButton
              icon={photo.isFavorite ? "heart-filled" : "heart"}
              active={photo.isFavorite}
              ariaLabel="Favoritkan video"
              testId="video-fav-btn"
              onClick={onToggleFavorite}
            />
          ) : null}
          {onToggleInfo ? (
            <IconButton
              icon="info"
              active={infoOpen}
              ariaLabel="Panel informasi"
              testId="video-info-btn"
              onClick={onToggleInfo}
            />
          ) : null}
          <ToggleButton
            icon="sliders"
            pressed={advancedMode}
            onPressedChange={setAdvancedMode}
            testId="video-advanced-toggle"
          >
            Mode Video Lanjutan
          </ToggleButton>
        </div>
      </div>

      <div ref={stageRef} className={styles.stage}>
        {codecError ? (
          <div className={styles.errorCard} data-testid="video-codec-fallback">
            <Icon name="alert-circle" size={28} />
            <div style={{ fontWeight: 600 }}>Format/codec video tidak dapat didekode langsung</div>
            <div style={{ color: "rgba(255,255,255,0.7)", fontSize: "var(--font-size-sm)" }}>
              File `.{photo.extension}` memerlukan codec eksternal. Buka di pemutar sistem Windows.
            </div>
            <Button variant="primary" icon="upload" onClick={onOpenExternal}>
              Buka di pemutar eksternal
            </Button>
          </div>
        ) : (
          <video
            ref={videoRef}
            data-testid="video-element"
            src={src}
            crossOrigin="anonymous"
            poster={poster}
            controls={false}
            playsInline
            preload="metadata"
            className={cx(styles.videoEl, fillMode && styles.videoFill)}
            style={{
              filter: `brightness(${brightness}%) contrast(${contrast}%) saturate(${saturation}%)`,
              transform: `rotate(${rotationDeg}deg) scale(${rotatedScale * (flipH ? -1 : 1)}, ${rotatedScale})`,
            }}
            onClick={togglePlay}
            onPlay={() => setPlaying(true)}
            onPause={() => setPlaying(false)}
            onLoadedMetadata={(e) => {
              const v = e.currentTarget;
              setDuration(Number.isFinite(v.duration) ? v.duration : 0);
              if (v.videoWidth > 0 && v.videoHeight > 0) {
                setVideoSize({ width: v.videoWidth, height: v.videoHeight });
              }
            }}
            onTimeUpdate={(e) => {
              const t = e.currentTarget.currentTime;
              setCurrentTime(t);
              if (
                abEnabled &&
                abStart !== null &&
                abEnd !== null &&
                abEnd > abStart &&
                t >= abEnd
              ) {
                e.currentTarget.currentTime = abStart;
              }
            }}
            onError={() => {
              if (isTauriRuntime()) setCodecError(true);
            }}
          />
        )}
      </div>

      <div className={styles.controlsDock}>
        <div className={styles.seekRow}>
          <div style={{ flex: 1 }}>
            <Slider
              ariaLabel="Posisi video"
              value={currentTime}
              min={0}
              max={Math.max(1, duration)}
              step={0.05}
              testId="video-seek-slider"
              onValueChange={seekTo}
            />
          </div>
          <div className={styles.timecode} data-testid="video-timecode">
            {formatTimecode(currentTime)} / {formatTimecode(duration)}
          </div>
        </div>

        <div className={styles.transportRow}>
          <IconButton
            icon={playing ? "pause" : "play"}
            ariaLabel={playing ? "Jeda" : "Putar"}
            testId="video-play-btn"
            onClick={togglePlay}
          />
          <IconButton
            icon="skip-back"
            ariaLabel="Mundur 5 detik"
            testId="video-skip-back"
            onClick={() => seekTo(currentTime - 5)}
          />
          <IconButton
            icon="skip-forward"
            ariaLabel="Maju 5 detik"
            testId="video-skip-forward"
            onClick={() => seekTo(currentTime + 5)}
          />

          <div className={styles.volumeWrap}>
            <IconButton
              icon={muted || volume === 0 ? "volume-off" : "volume"}
              ariaLabel={muted ? "Bunyikan" : "Bisukan"}
              testId="video-mute-btn"
              onClick={() => setMuted((m) => !m)}
            />
            <Slider
              ariaLabel="Volume"
              value={muted ? 0 : volume}
              min={0}
              max={100}
              testId="video-volume-slider"
              onValueChange={(val) => {
                setMuted(false);
                setVolume(val);
              }}
            />
          </div>

          <div className={styles.spacer} />

          <Button
            variant="ghost"
            size="sm"
            testId="video-pip-btn"
            onClick={() => void handleTogglePiP()}
          >
            PiP
          </Button>
          <IconButton
            icon={fullscreen ? "minimize" : "fullscreen"}
            ariaLabel="Layar penuh"
            testId="video-fullscreen-btn"
            onClick={onToggleFullscreen}
          />
        </div>

        {advancedMode ? (
          <div className={styles.advancedPanel} data-testid="video-advanced-panel">
            <div className={styles.advGroup}>
              <div className={styles.advTitle}>Presisi & Kecepatan</div>
              <div className={styles.advRow}>
                <Button
                  variant="secondary"
                  size="sm"
                  testId="video-step-back"
                  onClick={() => stepFrame(-1)}
                >
                  -1 Frame
                </Button>
                <Button
                  variant="secondary"
                  size="sm"
                  testId="video-step-forward"
                  onClick={() => stepFrame(1)}
                >
                  +1 Frame
                </Button>
                <Select<string>
                  value={playbackRate}
                  onValueChange={setPlaybackRate}
                  ariaLabel="Kecepatan putar"
                  triggerTestId="video-speed-select"
                  options={[...SPEED_OPTIONS]}
                />
              </div>
            </div>

            <div className={styles.advGroup}>
              <div className={styles.advTitle}>A–B Loop & Ulangi</div>
              <div className={styles.advRow}>
                <Button
                  variant="secondary"
                  size="sm"
                  testId="video-ab-set-a"
                  onClick={() => setAbPoint("a", videoRef.current?.currentTime ?? currentTime)}
                >
                  Set A
                </Button>
                <Button
                  variant="secondary"
                  size="sm"
                  testId="video-ab-set-b"
                  onClick={() => setAbPoint("b", videoRef.current?.currentTime ?? currentTime)}
                >
                  Set B
                </Button>
                <ToggleButton
                  icon="repeat"
                  pressed={abEnabled}
                  onPressedChange={setAbEnabled}
                  testId="video-ab-toggle"
                >
                  A–B
                </ToggleButton>
                <ToggleButton
                  icon="repeat"
                  pressed={loopVideo}
                  onPressedChange={setLoopVideo}
                  testId="video-loop-toggle"
                >
                  Loop
                </ToggleButton>
                <Button
                  variant="ghost"
                  size="sm"
                  testId="video-ab-clear"
                  onClick={() => {
                    setAbStart(null);
                    setAbEnd(null);
                    setAbEnabled(false);
                  }}
                >
                  Reset
                </Button>
              </div>
              <div className={styles.abStatus} data-testid="video-ab-status">
                {abStart !== null || abEnd !== null
                  ? `A–B: ${abStart !== null ? formatTimecode(abStart) : "--"} – ${abEnd !== null ? formatTimecode(abEnd) : "--"}`
                  : "A–B: Nonaktif"}
              </div>
            </div>

            <div className={styles.advGroup}>
              <div className={styles.advTitle}>Audio Boost & Frame</div>
              <Slider
                label="Audio Boost"
                value={audioBoost}
                defaultValue={100}
                min={0}
                max={200}
                formatValue={(v) => `${v}%`}
                testId="video-boost-slider"
                onValueChange={(val) => {
                  if (val > 100) ensureAudioBoostGraph();
                  setAudioBoost(val);
                }}
              />
              <div className={styles.advRow}>
                <Button
                  variant="secondary"
                  size="sm"
                  icon="camera"
                  testId="video-capture-btn"
                  onClick={handleCaptureFrame}
                >
                  Tangkap Frame (PNG)
                </Button>
              </div>
            </div>

            <div className={styles.advGroup}>
              <div className={styles.advTitle}>Visual & Transformasi</div>
              <Slider
                label="Kecerahan"
                value={brightness}
                defaultValue={100}
                min={50}
                max={150}
                formatValue={(v) => `${v}%`}
                testId="video-brightness-slider"
                onValueChange={setBrightness}
              />
              <Slider
                label="Kontras"
                value={contrast}
                defaultValue={100}
                min={50}
                max={150}
                formatValue={(v) => `${v}%`}
                testId="video-contrast-slider"
                onValueChange={setContrast}
              />
              <Slider
                label="Saturasi"
                value={saturation}
                defaultValue={100}
                min={0}
                max={200}
                formatValue={(v) => `${v}%`}
                testId="video-saturation-slider"
                onValueChange={setSaturation}
              />
              <div className={styles.advRow}>
                <Button
                  variant="secondary"
                  size="sm"
                  icon="rotate-cw"
                  testId="video-rotate-cw"
                  onClick={() => setRotationDeg((r) => (r + 90) % 360)}
                >
                  Putar 90°
                </Button>
                <Button
                  variant={flipH ? "primary" : "secondary"}
                  size="sm"
                  icon="compare"
                  testId="video-flip-h"
                  onClick={() => setFlipH((f) => !f)}
                >
                  Balik H
                </Button>
                <Button
                  variant={fillMode ? "primary" : "secondary"}
                  size="sm"
                  testId="video-fit-toggle"
                  onClick={() => setFillMode((f) => !f)}
                >
                  {fillMode ? "Fill" : "Fit"}
                </Button>
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={() => {
                    setBrightness(100);
                    setContrast(100);
                    setSaturation(100);
                    setRotationDeg(0);
                    setFlipH(false);
                    setFillMode(false);
                  }}
                >
                  Reset
                </Button>
              </div>
            </div>
          </div>
        ) : null}
      </div>
    </div>
  );
}
