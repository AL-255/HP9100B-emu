"""Build the 21-sheet HP 9100B vector edition with PyMuPDF.

    python tools/vector_pdf.py web/charts HP9100B-flowcharts.pdf
"""

import argparse
import gzip
from pathlib import Path

import pymupdf


# MediaBox in points on every sheet of the scanned D-09100-90370.
WIDTH, HEIGHT = 1238.28, 838.68
SHEETS = (
    "Control logic",
    "Display",
    "Display exit, director and program mode display",
    "Function entry",
    "Digit entry",
    "Program mode keys",
    "Subroutine call and return",
    "Learn",
    "Accumulate, sum and offset",
    "Normalize, complement and add",
    "Divide",
    "CORDIC entry",
    "Square root and multiply",
    "Tangent",
    "Arc tangent",
    "Rotate and initialize",
    "Natural logarithm",
    "Exponential",
    "ROM program steps",
    "Constants and transfer vectors",
    "Flowchart index",
)


def append_sheet(document, path):
    # Convert each SVG separately. Only the compressed PDF stream needs
    # to survive while the next sheet's geometry is being parsed.
    with gzip.open(path, "rb") as stream:
        svg = stream.read()
    with pymupdf.open(stream=svg, filetype="svg") as source:
        data = source.convert_to_pdf()
    with pymupdf.open(stream=data, filetype="pdf") as sheet:
        # trace_flowcharts.py records the source dimensions in points.
        bounds = sheet[0].rect
        if abs(bounds.width - WIDTH) > 0.01 or abs(bounds.height - HEIGHT) > 0.01:
            raise ValueError(f"{path} has an unexpected page size: {bounds}")
        if sheet[0].get_images() or sheet[0].get_fonts():
            raise ValueError(f"{path} contains images or fonts, expected paths only")
        document.insert_pdf(sheet)


def build(charts: Path, output: Path):
    with pymupdf.open() as document:
        bookmarks = []
        for number, title in enumerate(SHEETS, 1):
            path = charts / f"{number:02}.svgz"
            append_sheet(document, path)
            bookmarks.append([1, f"{number:02}  {title}", number])
        document.set_toc(bookmarks)
        document.set_metadata({
            "title": "HP 9100B flowcharts (09100-90370)",
            "subject": "Vector traces of the 1969 Hewlett-Packard drawings",
        })
        document.save(output, no_new_id=True)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("charts", type=Path, help="directory containing 01.svgz through 21.svgz")
    parser.add_argument("output", type=Path, help="destination PDF")
    args = parser.parse_args()
    try:
        build(args.charts, args.output)
    except (OSError, ValueError, RuntimeError) as exc:
        parser.error(str(exc))


if __name__ == "__main__":
    main()
