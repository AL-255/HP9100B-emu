"""Check every possible address before publishing the drawings."""

import gzip
import json
from pathlib import Path
import unittest
from xml.etree import ElementTree

from hp9100b.machine import MAIN, NEXT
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

    def test_sheet_routes(self):
        boxes = {key: box for file in CHARTS.glob("positions-*.json")
                 for key, box in json.loads(file.read_text()).items()}
        captions = json.loads((CHARTS / "captions.json").read_text())
        self.assertEqual(set(captions), {str(i) for i in range(2, 19)})
        self.assertTrue(all(captions.values()))
        routes = {}
        for file in CHARTS.glob("routes-*.json"):
            entries = json.loads(file.read_text())
            self.assertFalse(routes.keys() & entries.keys())
            routes.update(entries)
        for edge, path in routes.items():
            with self.subTest(edge=edge):
                base, _, branch = edge.partition(":")
                outgoing, incoming = base.replace(">>", ">").split(">")
                for key in (outgoing, incoming):
                    if key != "*":
                        self.assertIn(key, boxes)
                if branch:
                    self.assertIn(base, routes)
                    self.assertIn(branch, ("1", "2", "3"))
                if ">>" in edge or outgoing == "*":
                    self.assertNotIn(None, path)
                elif incoming == "*" or boxes[outgoing][0] != boxes[incoming][0]:
                    self.assertIn(None, path)
                if outgoing == incoming:
                    self.assertGreaterEqual(len(path), 3)
                self.assertLessEqual(path.count(None), 1)
                for point in path:
                    if point is not None:
                        x, y = point
                        self.assertTrue(0 < x < 4400 and 0 < y < 2981)
        self.assertEqual({k.split(">")[0] for k in routes if k[0] != "*"}, set(boxes))
        for state, successor in NEXT.items():
            self.assertIn(f"{state:02o}>{successor:02o}", routes)
        for pc, word in MAIN.items():
            if not word.test.startswith("@") and "ITBS" not in word.signals:
                for successor in (word.zero, word.one):
                    self.assertIn(f"{label(pc)}>{label(successor)}", routes)
                if word.zero == word.one and word.test != "-":
                    self.assertIn(f"{label(pc)}>{label(word.one)}:1", routes)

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
