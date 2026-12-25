import unittest

from hp9100b.memory import CHARACTERS, WORDS, CoreMemory


class CoreTests(unittest.TestCase):
    def setUp(self):
        self.core = CoreMemory()

    def test_full_core_capacity(self):
        # Probe one bit of the linear address at a time, so even aliases
        # between cells more than 63 positions apart are caught.
        locations = [
            (word, char, f52)
            for word in WORDS.values()
            for char, f52 in [(c, 0) for c in CHARACTERS] + [(0o20, 0), (0o20, 1)]
        ]
        self.assertEqual(len(locations), 640)
        for shift in (0, 6):
            expected = [(i >> shift) & 0o77 for i in range(640)]
            for (word, char, f52), value in zip(locations, expected):
                self.core.write(word, char, value, f52)
            self.assertEqual([self.core.read(*addr) for addr in locations], expected)

    def test_word_decode(self):
        # Columns and rows in the factory register map use Gray order.
        for base, page in ((0o20, "+"), (0o60, "-")):
            for i, label in enumerate("0123456789eabfcd"):
                self.assertEqual(WORDS[page + label], base + i)
        for name, addresses in {
            "X": [0, 4, 8, 12], "Y": [2, 6], "Z": [1], "T": [3, 7, 11, 15],
            "P": [5], "A": [13], "Yc": [10, 14], "Zc": [9],
        }.items():
            self.core.write(WORDS[name], 0, 0o71)
            for address in addresses:
                self.assertEqual(self.core.read(address, 0), 0o71)
                self.assertEqual(self.core.read(address | 0o40, 0), 0o71)
            self.core.write(WORDS[name], 0, 0)

    def test_sign_alias_and_destructive_read(self):
        self.core.write(0, 0o11, 0o23)
        self.core.write(0, 0o14, 0o26)
        self.assertEqual(self.core.destructive_read(0, 0o12), 0o23)
        self.assertEqual(self.core.read(0, 0o11), 0)
        self.assertEqual(self.core.read(0, 0o15, 1), 0o26)
        self.core.write(0, 0o15, 0o6)
        self.assertEqual(self.core.read(0, 0o14), 0o6)

    def test_instant_access_ignores_character_but_keeps_word(self):
        self.core.write(3, 0o20, 0o17)
        self.core.write(3, 0o20, 0o77, 1)
        self.core.write_register("T", [1] * 14)
        self.assertEqual(self.core.read(7, 0o30), 0o17)
        self.assertEqual(self.core.read(3, 0o37, 1), 0o77)
        self.assertEqual(self.core.read(2, 0o37, 1), 0)

    def test_service_manual_page_5(self):
        # 123456789078 ENT EXP 67, stored in +9. Program step inspection
        # exposes both guard digits although they are absent from the display.
        cells = (0, 9, 8, 7, 6, 5, 4, 3, 2, 1, 7, 6, 8, 7)
        self.core.write_register("+9", cells)
        self.assertEqual(self.core.read_register("+9"), cells)
        self.assertEqual([self.core.read(0o31, c) for c in (11, 12, 14, 15)], [7, 6, 8, 7])
        self.assertEqual(self.core.display("+9"), "+1.234567890  +67")

    def test_service_manual_pages_6_and_7(self):
        # CHG SIGN after and before entry produce visibly equal, distinct words.
        last = [0o40] * 7 + [3, 2, 0o21, 2, 0, 0o40, 0o40]
        first = [0o60] * 7 + [0o23, 0o22, 0o21, 2, 0, 0o60, 0o60]
        for cells in (last, first):
            self.core.write_register("+9", cells)
            self.assertEqual(self.core.display("+9"), "-1.23  +02")
            self.assertEqual(self.core.read_register("+9"), tuple(cells))

    def test_non_bcd_digits_are_retained(self):
        cells = [0o40] * 4 + [15, 14, 13, 12, 11, 10, 0, 0o21, 0, 0]
        self.core.write_register("X", cells)
        self.assertEqual(self.core.display("X"), "+-.ab.cd  -10")
        self.assertEqual(self.core.read_register("X"), tuple(cells))

    def test_range_and_partial_write(self):
        for address in ((-1, 0), (64, 0), (0, 32), (0, 0, 2)):
            with self.assertRaises(ValueError):
                self.core.read(*address)
        with self.assertRaises(ValueError):
            self.core.write(0, 0, 64)
        for bad in ([1] * 13, [1] * 13 + [-1]):
            with self.assertRaises(ValueError):
                self.core.write_register("X", bad)
        self.assertEqual(self.core.read_register("X"), (0,) * 14)
