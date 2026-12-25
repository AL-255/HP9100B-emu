"""Check every possible address before publishing the drawings."""

import gzip
import json
from pathlib import Path
import unittest
from xml.etree import ElementTree

from hp9100b.machine import MAIN
from hp9100b.rom import label
from hp9100b.rope import ROPE


CHARTS = Path(__file__).resolve().parents[1] / "web" / "charts"


class ChartTests(unittest.TestCase):
    def check_boxes(self, boxes, sheets):
        for key, (sheet, x, y, w, h) in boxes.items():
            with self.subTest(key=key, sheet=sheet):
                self.assertIn(sheet, sheets)
                self.assertTrue(0 < w <= 2 * min(x, 4400-x))
                self.assertTrue(0 < h <= 2 * min(y, 2981-y))

    def test_state_locations(self):
        main = {}
        for start, end in [(2,8), (9,15), (16,21)]:
            boxes = json.loads((CHARTS / f"positions-{start:02}-{end:02}.json").read_text())
            self.check_boxes(boxes, range(start, end+1))
            self.assertFalse(main.keys() & boxes.keys())
            main.update(boxes)
        self.assertEqual(set(main), {label(pc) for pc in MAIN})
        control = json.loads((CHARTS / "positions-01.json").read_text())
        self.check_boxes(control, {1})
        self.assertEqual(set(control), {f"{u:02o}" for u in ROPE})

    def test_tables(self):
        cells = json.loads((CHARTS / "table-cells.json").read_text())
        for sheet, numbers in [(19, range(256,512)), (20, range(256)), (21, range(512))]:
            boxes = cells[str(sheet)]
            self.check_boxes(boxes, {sheet})
            self.assertEqual(set(boxes), {label(i) for i in numbers})

    def test_vector_sheets(self):
        ns = "{http://www.w3.org/2000/svg}"
        for sheet in range(1, 22):
            with self.subTest(sheet=sheet), gzip.open(CHARTS / f"{sheet:02}.svgz") as source:
                root = ElementTree.parse(source).getroot()
                self.assertEqual(root.get('viewBox'), "0 0 10319 6989")
                self.assertEqual(len(root.findall(f"{ns}g/{ns}g")), 6 if sheet == 13 else 4)
                self.assertIn(f"Sheet {sheet}", root.findtext(ns + "title"))
                self.assertGreater(len(list(root.iter(ns+"path"))), 100)
                self.assertFalse({e.tag for e in root.iter()} -
                                 {ns+name for name in ("svg", "title", "desc", "g", "path")})
