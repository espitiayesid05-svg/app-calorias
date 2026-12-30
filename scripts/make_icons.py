#!/usr/bin/env python3
"""Write original street-art PNG icons without third-party libraries."""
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
    nx = (x + 0.5) / size
    ny = (y + 0.5) / size
    m = 0.08
    if nx < m or ny < m or nx > 1 - m or ny > 1 - m:
        qx = m - nx if nx < m else nx - (1 - m) if nx > 1 - m else 0
        qy = m - ny if ny < m else ny - (1 - m) if ny > 1 - m else 0
        if qx * qx + qy * qy > m * m:
            return (0, 0, 0, 0)

    # Dark wall with a little concrete grain.
    grain = 18 + ((x * 13 + y * 7) % 9)
    bg = (grain, grain + 2, grain, 255)

    # Lime spray halo.
    dx, dy = nx - 0.5, ny - 0.52
    r = (dx * dx + dy * dy) ** 0.5
    if 0.30 < r < 0.40:
        spray = int(180 + 50 * (1 - abs(r - 0.35) / 0.05))
        return (min(220, spray), 245, 70, 255)

    # Plate.
    if r < 0.28:
        shade = 1 - (r / 0.28) * 0.12
        return (int(214 * shade), int(255 * shade), int(78 * shade), 255)
    if r < 0.32:
        return (18, 20, 16, 255)

    # Magenta drip.
    if 0.46 < nx < 0.52 and 0.70 < ny < 0.70 + (nx - 0.46) * 2.2:
        return (255, 79, 163, 255)

    # Cyan tag dash.
    if 0.18 < nx < 0.34 and 0.20 < ny < 0.26:
        return (61, 240, 255, 255)

    return bg


def main() -> None:
    OUT.mkdir(parents=True, exist_ok=True)
    for size, name in ((180, "apple-touch-icon.png"), (192, "icon-192.png"), (512, "icon-512.png")):
        write_png(OUT / name, size, pixel)
    print("wrote icons", OUT)


if __name__ == "__main__":
    main()
