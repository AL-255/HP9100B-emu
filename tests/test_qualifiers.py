import unittest
from types import SimpleNamespace

from hp9100b.qualifiers import met


class QualifierTest(unittest.TestCase):
    def setUp(self):
        self.cpu = SimpleNamespace(b=0, c=0, e=0, w=0, f=0, pc=0, pins={})

    def test_counter_decodes_ignore_instant_access_bit(self):
        for c in range(32):
            self.cpu.c = c
            for name, values in {
                "YDZR": (0,), "YDNE": (9,), "YSIN": (10, 13),
                "YEZR": (11,), "YENE": (12,), "YGZR": (14,),
            }.items():
                self.assertEqual(met(self.cpu, name), c % 16 in values)
            self.assertEqual(met(self.cpu, "YMSD"), met(self.cpu, "YDNE+YENE"))
            self.assertEqual(met(self.cpu, "YLSD"), met(self.cpu, "YGZR+YEZR"))

    def test_buffer_decodes(self):
        for b in range(64):
            self.cpu.b = b
            self.assertEqual(met(self.cpu, "BFU + BFZ"), b % 16 in (0, 1))
            self.assertEqual(met(self.cpu, "YBFN"), b % 16 == 9)
            self.assertEqual(met(self.cpu, "YSPR"), b == 0o51)
            self.assertEqual(met(self.cpu, "YB2111"), b % 16 in (7, 15))
            self.assertEqual(met(self.cpu, "YB2102"), b % 16 in (4, 5, 12, 13))
            self.assertEqual(met(self.cpu, "YB0022"), b % 16 <= 3)
            self.assertEqual(met(self.cpu, "YSQC"), met(self.cpu, "F24") and b % 4 == 2)

    def test_counter_bits_and_stop_key(self):
        self.cpu.pc = 0o21 << 4 | 0o10
        self.assertTrue(met(self.cpu, "F04"))
        self.assertTrue(met(self.cpu, "F00"))
        self.assertTrue(met(self.cpu, "E10"))
        self.assertTrue(met(self.cpu, "YF13"))
        self.cpu.b = 1
        self.assertTrue(met(self.cpu, "YSQL"))
        self.cpu.pc |= 1
        self.assertFalse(met(self.cpu, "YSQL"))
        self.cpu.b = 0o41
        self.assertTrue(met(self.cpu, "YSQL"))

    def test_numeric_entry(self):
        self.cpu.b = 9
        self.assertFalse(met(self.cpu, "YSQN"))
        self.cpu.pc = 8
        self.assertTrue(met(self.cpu, "YSQN"))
        self.cpu.pins["NPSE"] = False
        self.assertFalse(met(self.cpu, "YSQN"))
        self.cpu.b = 8
        self.assertTrue(met(self.cpu, "YSQN"))

    def test_display_exit_inputs(self):
        self.cpu.pins.update(YKDN=True, YCPS=True)
        self.assertTrue(met(self.cpu, "YSQH+NDSP"))
        self.cpu.f = 0o20
        self.assertFalse(met(self.cpu, "YSQH+NDSP"))
        self.assertFalse(met(self.cpu, "YSQK"))
        self.cpu.w = 1
        self.assertTrue(met(self.cpu, "YSQK"))
        self.cpu.pins["NDGO"] = False
        self.assertFalse(met(self.cpu, "YSQK"))

    def test_unknown_term_is_always_an_error(self):
        with self.assertRaises(ValueError):
            met(self.cpu, "YBFZ+TYPO")
        with self.assertRaises(ValueError):
            met(self.cpu, "F14")
