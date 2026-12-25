"""Performance assurance, HP 09100-90034 (January 1971), pp. 22–23.

Expected values use the printed ten digits. Inspect the contents of
magnetic core, where a blank following the number is an implicit zero.
"""

import unittest

from hp9100b.machine import Machine, addr
from hp9100b.__main__ import expand


def enter(cpu, keys):
    for key in expand(keys.split()):
        cpu.press(key)


class ServiceManualTests(unittest.TestCase):
    def check_register(self, cpu, word, expected):
        self.assertEqual(cpu.core.display(word), expected)
        self.assertFalse(cpu.error)

    def test_32_digit_entry(self):
        cpu = Machine()
        enter(cpu, "CLRX PI")
        self.check_register(cpu, "X", "+3.141592653  +00")
        enter(cpu, "99 SQRT")
        self.check_register(cpu, "X", "+9.949874371  +00")

    def test_33_trig(self):
        for key, result in [("SIN", "5735764363"), ("COS", "8191520442"),
                            ("TAN", "7002075381")]:
            with self.subTest(key=key):
                cpu = Machine()
                enter(cpu, "CLRX 35 " + key)
                self.check_register(cpu, "X", f"+{result[0]}.{result[1:]}  -01")
                enter(cpu, "ARC " + key)
                self.check_register(cpu, "X", "+3.499999999  +01")

    def test_33_exponential(self):
        for keys, result in [
            ("3 EX", "+2.008553692  +01"),
            ("50 LN", "+3.912023005  +00"),
            ("50 LOG", "+1.698970004  +00"),
            ("5 HYPER SIN", "+7.420321057  +01"),
            ("5 HYPER COS", "+7.420994852  +01"),
            ("4 HYPER TAN", "+9.993292997  -01"),
        ]:
            with self.subTest(keys=keys):
                cpu = Machine()
                enter(cpu, "CLRX " + keys)
                self.check_register(cpu, "X", result)

    def test_34_integer(self):
        cpu = Machine()
        enter(cpu, "CLRX 123.456 INT")
        self.check_register(cpu, "X", "+1.23  +02")
        enter(cpu, "-")
        self.check_register(cpu, "Y", "-1.23  +02")
        enter(cpu, "ABS")
        self.check_register(cpu, "Y", "+1.23  +02")

    def test_35_coordinates(self):
        cpu = Machine()
        enter(cpu, "CLRX 3 UP 4 POLAR")
        self.check_register(cpu, "Y", "+3.686989764  +01")
        self.check_register(cpu, "X", "+5.000000000  +00")
        enter(cpu, "RECT")
        self.check_register(cpu, "Y", "+2.999999999  +00")
        self.check_register(cpu, "X", "+4.000000000  +00")

    def test_38_storage(self):
        cpu = Machine()
        enter(cpu, "CLRX PI UP Y->() 2 HYPER 2")
        for name in ("X", "Y", "+2"):
            self.check_register(cpu, name, "+3.141592653  +00")

    def test_stan_rom_sequence(self):
        # Sheet 14, B20. From T IA1 = 43, UP 3 6 0 / then RTN 2217.
        cpu = Machine(pc=addr("2103"), control=0, w=0o11, c=14, e=9)
        seen = []
        for _ in range(50000):
            if cpu.control == 0o24:  # N5 reads the next key
                seen.append(cpu.pc)
            if not cpu.control and cpu.pc == addr("3204"):
                break
            cpu.tick()
        else:
            self.fail(f"did not reach D20, stopped at {cpu}")
        self.assertEqual(seen, [addr(p) for p in
                         ("2203", "2202", "2201", "2200", "2211", "2210")])
        self.assertEqual(cpu.core.read(3, 16), 0o47)

    def test_33_inverse_hyperbolic(self):
        for key, number in [("SIN", "5"), ("COS", "5"), ("TAN", "4")]:
            with self.subTest(key=key):
                cpu = Machine()
                enter(cpu, f"CLRX {number} HYPER {key} ARC HYPER {key}")
                self.check_register(cpu, "X", f"+{number}.000000000  +00")

    def test_34_accumulators(self):
        cpu = Machine()
        enter(cpu, "CLR PI UP ACC+ ACC- RCL")
        for name in ("X", "Y"):
            self.check_register(cpu, name, "+0.000000000  +00")

    def test_39_nested_subroutines(self):
        cpu = Machine()
        cpu.press("END")
        calls = ["GOTO SUBRTN " + word + " 0" for word in ("1", "- 2", "+ 3", "4", "5")]
        expected = ["+1", "-2", "+3", "+4", "+5", "+4", "+3", "-2", "+1", "+0"]
        for sequence, result in zip(calls + ["SUBRTN"] * 5, expected, strict=True):
            enter(cpu, sequence)
            cpu.pins["YRUN"] = False
            for _ in range(3):
                cpu.tick()
                cpu.run_until(addr("0301"))
            self.assertTrue(cpu.core.display("P").startswith(result + ".0"))
            cpu.pins["YRUN"] = True
