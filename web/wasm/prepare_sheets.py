"""Prepare the traced SVGs for the WASM viewer. Run after web/build.js."""

import argparse
from pathlib import Path
import re

import pymupdf


WIDTH, HEIGHT = 4400, 2981
# White margins allow bilinear sampling across the edges at every zoom.
# Keep these dimensions and the file signature in sync with sheet.c.
STRIDE, ROWS = 4480, 3072
QUANTIZE = bytes((shade + 8) // 17 for shade in range(256))


def encode(pixels: bytes) -> bytes:
    """A packet is a white skip or up to 128 samples, two grays per byte."""
    data = bytearray(b"HPG1")
    cursor = 0
    # The padded page always ends with a white run. Tiny gaps are cheaper
    # to encode as part of the surrounding ink than as two extra packets.
    for gap in re.finditer(rb"\x0f{3,}", pixels):
        while cursor < gap.start():
            end = min(cursor + 128, gap.start())
            data.append(0x80 | (end - cursor - 1))
            run = pixels[cursor:end] + b"\x0f"
            data.extend(a * 16 + b for a, b in zip(run[::2], run[1::2]))
            cursor = end
        count, tail = divmod(gap.end() - cursor, 128)
        data.extend(b"\x7f" * count)
        if tail:
            data.append(tail - 1)
        cursor = gap.end()
    if cursor != len(pixels) or len(data) > 1 << 20:
        raise ValueError("invalid sheet padding or oversized WASM input")
    return data


def prepare(path: Path) -> None:
    with pymupdf.open(path) as document:
        page = document[0]
        # MuPDF rounds bounds outwards. Avoid a spurious extra pixel.
        scale = pymupdf.Matrix((WIDTH - .01) / page.rect.width, (HEIGHT - .01) / page.rect.height)
        pixmap = page.get_pixmap(matrix=scale, colorspace=pymupdf.csGRAY)
        if (pixmap.width, pixmap.height) != (WIDTH, HEIGHT):
            raise ValueError(f"{path}: unexpected sheet dimensions")
        gray = pixmap.samples.translate(QUANTIZE)
    image = bytearray(b"\x0f") * (STRIDE * ROWS)
    offset = ((ROWS - HEIGHT) // 2) * STRIDE + (STRIDE - WIDTH) // 2
    for y in range(HEIGHT):
        image[offset:offset + WIDTH] = gray[y * WIDTH:(y + 1) * WIDTH]
        offset += STRIDE
    path.with_suffix(".bin").write_bytes(encode(image))


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("charts", type=Path)
    args = parser.parse_args()
    # Sheets 19–21 are reference tables and never appear in a flow pane.
    for number in range(1, 19):
        prepare(args.charts / f"{number:02}.svg")
