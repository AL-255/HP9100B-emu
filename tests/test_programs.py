import unittest

from hp9100b.programs import CODES, PROGRAMS


class ProgramsTest(unittest.TestCase):
    def test_key_codes(self):
        self.assertEqual(len(CODES), 64)
        self.assertEqual(set(CODES.values()), set(range(64)))
        self.assertEqual([CODES[key] for key in "0123456789eabfcd"], list(range(16)))
        self.assertEqual(CODES["EXP"], 0o26)
        self.assertEqual(CODES["EX"], 0o74)
        self.assertEqual(CODES["LN10"], 0o51)
        self.assertEqual(CODES["SUBRTN"], 0o77)

    def test_sheet_19_coverage(self):
        blank = {(0o22 << 4) | 4, 0o34 << 4}
        self.assertEqual(set(PROGRAMS), set(range(256, 512)) - blank)
        for address, step in PROGRAMS.items():
            with self.subTest(address=address):
                if step.startswith("RTN "):
                    vector = int(step[4:6], 8) << 4 | int(step[6:], 8)
                    self.assertRegex(PROGRAMS[vector], r"^[0-3][0-7][01][0-7]$")
                elif step.isdigit() and len(step) == 4:
                    self.assertRegex(step, r"^[0-3][0-7][01][0-7]$")
                else:
                    self.assertIn(step, CODES)

    def test_sheet_14_tangent_argument(self):
        # Both angle units reach D20 via 22:17.
        row = 0o22 << 4
        for start, steps in [(3, "UP 3 6 0 /"), (0o16, "UP PI UP + DOWN /")]:
            index = start
            for expected in steps.split():
                self.assertEqual(PROGRAMS[row | index], expected)
                index = index - 1 if index else 9
            self.assertEqual(PROGRAMS[row | index], "RTN 2217")
        self.assertEqual(PROGRAMS[row | 0o17], "3204")
