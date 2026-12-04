"""Generate deterministic real image fixtures for PhotoPeak E2E QA."""

from __future__ import annotations

import os
import struct
import zlib
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent.parent
PHOTOS_DIR = ROOT / "qa" / "fixtures" / "photos"
BAD_DIR = ROOT / "qa" / "fixtures" / "bad"
OUT_DIR = ROOT / "qa" / "fixtures" / "out"
BATCH_OUT_DIR = OUT_DIR / "batch"


def _png_chunk(chunk_type: bytes, data: bytes) -> bytes:
    chunk = chunk_type + data
    return struct.pack(">I", len(data)) + chunk + struct.pack(">I", zlib.crc32(chunk) & 0xFFFFFFFF)


def write_png(path: Path, width: int, height: int, rgba_fn) -> None:
    raw = bytearray()
    for y in range(height):
        raw.append(0)  # filter type 0
        for x in range(width):
            r, g, b, a = rgba_fn(x, y, width, height)
            raw.extend((r & 0xFF, g & 0xFF, b & 0xFF, a & 0xFF))
    ihdr = struct.pack(">IIBBBBB", width, height, 8, 6, 0, 0, 0)
    idat = zlib.compress(bytes(raw), level=6)
    data = b"\x89PNG\r\n\x1a\n" + _png_chunk(b"IHDR", ihdr) + _png_chunk(b"IDAT", idat) + _png_chunk(b"IEND", b"")
    path.write_bytes(data)


def write_bmp(path: Path, width: int, height: int) -> None:
    row_stride = (width * 3 + 3) & ~3
    pixel_size = row_stride * height
    file_size = 54 + pixel_size
    header = struct.pack("<2sIHHI", b"BM", file_size, 0, 0, 54)
    dib = struct.pack("<IIIHHIIIIII", 40, width, height, 1, 24, 0, pixel_size, 2835, 2835, 0, 0)
    rows = bytearray()
    for y in range(height):
        row = bytearray()
        for x in range(width):
            row.extend(((x * 255) // max(1, width - 1), (y * 255) // max(1, height - 1), 180))
        while len(row) < row_stride:
            row.append(0)
        rows.extend(row)
    path.write_bytes(header + dib + bytes(rows))


def write_gif(path: Path) -> None:
    # Minimal valid 2x2 GIF89a
    gif = (
        b"GIF89a"
        + struct.pack("<HHBBB", 2, 2, 0x80, 0, 0)
        + b"\x20\x80\xff\xff\x40\x20"  # 2-color global color table
        + b"\x2c\x00\x00\x00\x00\x02\x00\x02\x00\x00"  # image descriptor
        + b"\x02\x02\x44\x01\x00"  # LZW minimum code size 2 + data
        + b"\x3b"  # trailer
    )
    path.write_bytes(gif)


def write_svg(path: Path) -> None:
    svg = """<svg xmlns="http://www.w3.org/2000/svg" width="400" height="300" viewBox="0 0 400 300">
  <defs>
    <linearGradient id="g" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0%" stop-color="#2563eb"/>
      <stop offset="100%" stop-color="#10b981"/>
    </linearGradient>
  </defs>
  <circle cx="200" cy="150" r="110" fill="url(#g)"/>
  <polygon points="200,70 270,210 130,210" fill="#ffffff" opacity="0.88"/>
</svg>
"""
    path.write_text(svg, encoding="utf-8")


def ensure_fixtures() -> None:
    PHOTOS_DIR.mkdir(parents=True, exist_ok=True)
    BAD_DIR.mkdir(parents=True, exist_ok=True)
    OUT_DIR.mkdir(parents=True, exist_ok=True)
    BATCH_OUT_DIR.mkdir(parents=True, exist_ok=True)

    # 1. Landscape PNG
    write_png(
        PHOTOS_DIR / "01_landscape.png",
        640,
        420,
        lambda x, y, w, h: ((x * 255) // w, (y * 255) // h, 200, 255),
    )

    # 2. Transparent PNG (alpha border)
    def transparent_fn(x: int, y: int, w: int, h: int):
        dx = x - w // 2
        dy = y - h // 2
        if dx * dx + dy * dy <= (min(w, h) // 3) ** 2:
            return (64, 156, 255, 255)
        return (0, 0, 0, 0)

    write_png(PHOTOS_DIR / "02_transparent.png", 320, 320, transparent_fn)

    # 3. Portrait PNG
    write_png(
        PHOTOS_DIR / "03_portrait.png",
        360,
        540,
        lambda x, y, w, h: (220, (x * 255) // w, (y * 255) // h, 255),
    )

    # 4. SVG
    write_svg(PHOTOS_DIR / "04_vector.svg")

    # 5. BMP
    write_bmp(PHOTOS_DIR / "05_sample.bmp", 320, 240)

    # 6. GIF
    write_gif(PHOTOS_DIR / "06_tiny.gif")

    # 7. Bad / Corrupt fixtures
    (BAD_DIR / "empty.png").write_bytes(b"")
    (BAD_DIR / "corrupt.jpg").write_bytes(b"NOT_A_REAL_JPEG_BYTES_1234567890")


if __name__ == "__main__":
    ensure_fixtures()
    print(f"Fixtures created in {PHOTOS_DIR} ({len(list(PHOTOS_DIR.iterdir()))} files)")
