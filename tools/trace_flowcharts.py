"""Trace the full, uncropped HP D-09100-90370 sheets into layered vector paths.

Requires NumPy, OpenCV, PyMuPDF and the Potrace 1.16 executable on PATH.
Run from the project root with the supplied 21-page PDF as the argument.
"""
from argparse import ArgumentParser
import gzip
from pathlib import Path
import subprocess

import cv2
import numpy as np
import pymupdf


# Preserve faint pencil lines, title blocks, lettering, and solid symbols.
# Starting at the lightest ink, each darker contour covers the previous one.
LEVELS = ((224, "bfbfbf"), (160, "808080"), (96, "404040"), (32, "101010"))


def contours(scan, threshold):
    height, width = scan.shape
    pbm = f"P4\n{width} {height}\n".encode() + np.packbits(scan < threshold, axis=1).tobytes()
    traced = subprocess.run(
        ["potrace", "-b", "svg", "-u", "2", "-t", "2", "-a", "1.10",
         "-O", "0.25", "-o", "-", "-"],
        input=pbm, stdout=subprocess.PIPE, check=True
    ).stdout
    return traced[traced.index(b"<path"):traced.rindex(b"</g>")]


def draw(document, number, directory):
    page = document[number-1]
    image, = page.get_images()
    pixels = pymupdf.Pixmap(document, image[0])
    w, h = pixels.width, pixels.height
    if pixels.n != 1 or (w, h) != (10319, 6989) or page.rotation:
        raise ValueError("Expected the original full-page grayscale JPX scans")
    source = np.frombuffer(pixels.samples_mv, np.uint8).reshape(h, w)
    # Less than one source pixel of smoothing suppresses compression grain.
    ink = cv2.GaussianBlur(source, (5, 5), 0.8)
    svg = [
        f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 {w} {h}" '
        f'width="{page.rect.width:.2f}pt" height="{page.rect.height:.2f}pt">\n'
        f'<title>HP 9100B · D-09100-90370 · August 1969 · Sheet {number}</title>\n'
        '<desc>Full-sheet vector trace of the original drawing. Potrace 1.16.</desc>\n'
        f'<path fill="white" d="M0 0H{w}V{h}H0Z"/>\n'
        f'<g transform="translate(0 {h}) scale(.5 -.5)">\n'.encode()
    ]
    # Preserve the very pale lettering and interrupted rules on sheet 13.
    levels = ((246, "e8e8e8"), (235, "d7d7d7")) + LEVELS if number == 13 else LEVELS
    for threshold, color in levels:
        svg.extend((f'<g fill="#{color}">\n'.encode(), contours(ink, threshold), b'</g>\n'))
    svg.append(b'</g>\n</svg>\n')
    path = directory / f'{number:02d}.svgz'
    path.write_bytes(gzip.compress(b''.join(svg), compresslevel=7, mtime=0))
    print(path, path.stat().st_size, flush=True)


if __name__ == "__main__":
    cli = ArgumentParser(description=__doc__)
    cli.add_argument("pdf", type=Path)
    cli.add_argument("--out", type=Path, default=Path("web/charts"))
    cli.add_argument("--sheets", nargs="+", type=int, default=range(1, 22))
    args = cli.parse_args()
    args.out.mkdir(exist_ok=True, parents=True)
    cv2.setNumThreads(2)
    with pymupdf.open(args.pdf) as source:
        if len(source) != 21:
            cli.error("Expected the 21-sheet August 1969 HP 9100B flowchart")
        for sheet in args.sheets:
            draw(source, sheet, args.out)
