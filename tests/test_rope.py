import unittest

from hp9100b.rope import LINES, ROPE, toggle_mask


class RopeTest(unittest.TestCase):
    def test_drive_lines_and_toroids(self):
        self.assertEqual(set(ROPE), set(range(64)) - {0o05, 0o15})
        for signals in ROPE.values():
            self.assertEqual(signals, tuple(line for line in LINES if line in signals))
        # Number of dots across each row on D-09100-66551, starting at ISRS.
        self.assertEqual(
            [sum(line in signals for signals in ROPE.values()) for line in LINES],
            [1, 17, 4, 2, 2, 3, 3, 1, 5, 3, 3, 10, 4, 5, 8, 6, 5, 3, 4, 6, 2,
             20, 23, 25, 6, 30, 23, 7, 33],
        )

    def test_control_edges(self):
        # Trace the arrows on D-09100-90370-1 with external JK terms inactive.
        # Stop at each decision or take the branch selected by that assumption.
        paths = [
            "00 40 00", "41 00", "42 00", "43 03 01 00", "44 00", "45 00", "46 00",
            "47 07 77", "50 40", "57 57", "17 17", "13 53 50",
            "10 60 00", "30 60", "16 20 07", "36 20",
            "70 26 66 52 61 00", "71 61", "72 51 67 00",
            "73 63 33 37 27 37", "23 61",
            "76 35 25 34 74 22 64 74", "54 62 12 34", "55 61",
            "77 32 65 11 31 02 56 21 24 04 61", "75 06 11", "14 61",
        ]
        covered = set()
        for path in paths:
            addresses = [int(s, 8) for s in path.split()]
            for address, successor in zip(addresses, addresses[1:]):
                with self.subTest(address=f"{address:02o}"):
                    self.assertEqual(address ^ toggle_mask(address), successor)
                    covered.add(address)
        self.assertEqual(covered, set(ROPE))

    def test_read_and_store(self):
        self.assertEqual(set(ROPE[0o10]), {"IRDM", "ISAN", "IC63", "IC64", "IC65"})
        self.assertEqual(set(ROPE[0o30]), {"IRDM", "IC63", "IC65"})
        self.assertEqual(set(ROPE[0o60]), {"IWTM", "IC64", "IC65"})
