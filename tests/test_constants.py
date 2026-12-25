import math
import unittest

from hp9100b.machine import Machine
from hp9100b.rom import CONSTANTS, INDIRECT, addr


class ConstantTests(unittest.TestCase):
    def test_sheet_20_fields(self):
        self.assertEqual(len(CONSTANTS), 117)
        self.assertEqual(len(INDIRECT), 26)
        self.assertFalse(CONSTANTS.keys() & INDIRECT.keys())
        for source, first in INDIRECT.items():
            # RIA may complement only the low seven address bits.
            self.assertEqual(source >> 7, first >> 7)
            self.assertIn(first, CONSTANTS)
        self.assertEqual(CONSTANTS[addr("0212")], (6, 1))
        self.assertEqual(CONSTANTS[addr("0215")], (0, 2))
        self.assertEqual(CONSTANTS[addr("1715")], (6, 3))
        self.assertEqual(CONSTANTS[addr("1612")], (9, 16))

    def load(self, pc, b=0):
        # The two literal calls increment C from D9 to Ds. The rotation
        # call exchanges C with E to start at G0, and writes into T.
        cpu = Machine(pc=addr(pc), control=0, c=9, e=14, b=b,
                      w=2 if pc == "3005" else 1)
        trace = []
        for _ in range(150):
            trace.append((cpu.control, cpu.pc, cpu.c))
            cpu.tick()
            if cpu.control == 0:
                break
        self.assertEqual(trace[-2][0], 0o55)  # C7
        self.assertEqual(trace[-1][:2], (0o61, addr("0701")))  # Z
        self.assertEqual((cpu.control, cpu.pc), (0, addr("1400")))
        raw = cpu.core.read_register("T" if pc == "3005" else "X")
        digits = "".join(str(v & 15) for v in raw[9::-1] + raw[13:11:-1])
        return digits, trace

    def test_pi_and_ln10(self):
        for state, first, digits in [
            ("2416", "0215", "314159265360"),
            ("2411", "1516", "230258509299"),
        ]:
            with self.subTest(state=state):
                got, trace = self.load(state)
                self.assertEqual(got, digits)
                # Read two zeroes from the first RCB word, then step
                # back one secondary address through C4, C5 and C6.
                self.assertEqual([u for u, _, _ in trace[5:19]], [
                    0o76, 0o35, 0o25, 0o34, 0o74, 0o22, 0o64, 0o74,
                    0o22, 0o64, 0o54, 0o62, 0o12, 0o34,
                ])
                self.assertEqual([a for u, a, _ in trace if u == 0o34],
                                 [addr(first) - i for i in range(14)])
                self.assertEqual([c for u, _, c in trace if u == 0o22],
                                 [*range(10, 16), *range(10)])

    def test_rotation_streams(self):
        # Check the inferred pointers against the quantities SROT uses.
        # Compare after decimal alignment. The printed digits are
        # approximations, including the final 99 at the end of pi/4.
        for flag, function in [(0, math.atan), (16, math.log1p)]:
            for i, char in enumerate((14, 15, *range(10))):
                with self.subTest(flag=flag, i=i):
                    digits, trace = self.load("3005", flag | char)
                    self.assertEqual([c for u, _, c in trace if u == 0o22],
                                     [14, 15, *range(10)])
                    self.assertAlmostEqual(int(digits) * 10 ** (-12 - i),
                                           function(10 ** -i), delta=5e-12)
        self.assertEqual(self.load("3005", 14)[0], "785398163399")
        self.assertEqual(self.load("3005", 30)[0], "693147180560")
