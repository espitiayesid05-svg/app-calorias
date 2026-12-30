#!/usr/bin/env python3
"""Write simple PNG icons without third-party libraries."""
import struct
import zlib
from pathlib import Path

OUT = Path(__file__).resolve().parents[1] / "public" / "icons"


def chunk(tag: bytes, data: bytes) -> bytes:
    return struct.pack(">I", len(data)) + tag + data + struct.pack(">I", zlib.crc32(tag + data) & 0xFFFFFFFF)


def write_png(path: Path, size: int, rgba_fn) -> None:
    raw = bytearray()
    for y in range(size):
        raw.append(0)
        for x in range(size):
            raw.extend(rgba_fn(x, y, size))
    ihdr = struct.pack(">IIBBBBB", size, size, 8, 6, 0, 0, 0)
    png = b"\x89PNG\r\n\x1a\n" + chunk(b"IHDR", ihdr) + chunk(b"IDAT", zlib.compress(bytes(raw), 9)) + chunk(b"IEND", b"")
    path.write_bytes(png)


def pixel(x, y, size):
    # Warm cream background, terracotta plate, green leaf mark.
    nx = (x + 0.5) / size
    ny = (y + 0.5) / size
    cx, cy = 0.5, 0.52
    dx, dy = nx - cx, ny - cy
    r = (dx * dx + dy * dy) ** 0.5
    # rounded square mask
    m = 0.08
    if nx < m or ny < m or nx > 1 - m or ny > 1 - m:
        # soft corners
        qx = m - nx if nx < m else nx - (1 - m) if nx > 1 - m else 0
        qy = m - ny if ny < m else ny - (1 - m) if ny > 1 - m else 0
        if qx * qx + qy * qy > m * m:
            return (0, 0, 0, 0)
    bg = (255, 246, 236, 255)
    if r < 0.34:
        # plate
        shade = 1 - (r / 0.34) * 0.08
        return (int(196 * shade), int(92 * shade), int(58 * shade), 255)
    if r < 0.38:
        return (232, 168, 92, 255)
    # leaf
    lx, ly = nx - 0.62, ny - 0.34
    if (lx * lx) / 0.012 + (ly * ly) / 0.028 < 1 and lx + ly * 0.2 < 0.08:
        return (46, 125, 78, 255)
    return bg


def main() -> None:
    OUT.mkdir(parents=True, exist_ok=True)
    for size, name in ((180, "apple-touch-icon.png"), (192, "icon-192.png"), (512, "icon-512.png")):
        write_png(OUT / name, size, pixel)
    print("wrote icons", OUT)


if __name__ == "__main__":
    main()
