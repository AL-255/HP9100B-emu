import unittest

from hp9100b.machine import Machine
from hp9100b.rom import addr, PRINTED_VECTORS, VECTORS


def keys(sequence):
    cpu = Machine()
    cpu.press("CLRX")
    for key in sequence.split():
        cpu.press(key)
    return cpu


class ControlTests(unittest.TestCase):
    def test_startup(self):
        cpu = Machine()
        for u in (0o26, 0o66, 0o52, 0o61):
            self.assertEqual(cpu.control, u)
            cpu.tick()
        self.assertEqual((cpu.control, cpu.pc), (0, addr("0300")))

    def test_inhibited_branch(self):
        cpu = Machine(control=0, pc=addr("0300"))
        cpu.tick()
        self.assertEqual(cpu.control, 0o45)
        cpu.tick()
        self.assertEqual(cpu.pc, addr("0306"))

    def test_read_restore(self):
        cpu = Machine(control=0, pc=addr("0001"))
        cpu.core.write(0, 1, 0o65)
        for u in (0, 0o40):
            self.assertEqual(cpu.control, u)
            cpu.tick()
        self.assertEqual(cpu.control, 0o10)
        self.assertEqual(cpu.b, 63)
        cpu.tick()
        self.assertEqual(cpu.control, 0o60)
        self.assertEqual(cpu.core.read(0, 1), 0)
        self.assertEqual(cpu.b, 0o65)
        cpu.tick()
        self.assertEqual(cpu.core.read(0, 1), 0o65)

    def test_vector_discrepancies(self):
        for cell, printed, used in [("0403", "1700", "1200"), ("0411", "1304", "1204")]:
            self.assertEqual(PRINTED_VECTORS[addr(cell)], addr(printed))
            self.assertEqual(VECTORS[addr(cell)], addr(used))

    def test_timeout(self):
        with self.assertRaises(TimeoutError):
            Machine().run_until(addr("0300"), 3)


class KeyboardTests(unittest.TestCase):
    def test_arithmetic_returns_in_y(self):
        for seq, result in [
            ("9 UP 9 +", "+1.8  +01"),
            ("2 UP 3 -", "-1.  +00"),
            ("1 2 UP 3 *", "+3.6  +01"),
            ("3 CHS UP 2 *", "-6.  +00"),
            ("6 UP 3 /", "+2.000000000  +00"),
        ]:
            with self.subTest(seq=seq):
                cpu = keys(seq)
                self.assertEqual(cpu.core.display("Y"), result)
                self.assertFalse(cpu.error)

    def test_sqrt(self):
        self.assertEqual(keys("2 SQRT").core.display("X"), "+1.414213562  +00")
        self.assertTrue(keys("1 CHS SQRT").error)

    def test_pi(self):
        cpu = keys("PI")
        self.assertEqual(cpu.core.display("X"), "+3.141592653  +00")
        self.assertEqual(cpu.core.read(0, 15) & 15, 6)

    def test_refresh_preserves_entry(self):
        cpu = keys("1 DEC 2 3 CHS")
        for _ in range(3):
            cpu.tick()
            cpu.run_until(addr("0301"))
            self.assertEqual(cpu.core.display("X"), "-1.23  +00")
        cpu.press("CHS")
        self.assertEqual(cpu.core.display("X"), "+1.23  +00")

    def test_decimal_entry(self):
        self.assertEqual(keys("0 DEC 1 2 5").core.display("X"), "+1.25  -01")
        self.assertEqual(keys("1 DEC 2 3 EXP 4 CHS 5").core.display("X"), "+1.23  -45")

    def test_signs(self):
        self.assertEqual(keys("6 CHS UP 3 /").core.display("Y"), "-2.000000000  +00")
        cpu = keys("1 CHS UP 4 CHS RUP RDOWN")
        self.assertEqual(cpu.core.display("X"), "-4.  +00")
        self.assertEqual(cpu.core.display("Y"), "-1.  +00")

    def test_division_error_and_reset(self):
        cpu = Machine()
        self.assertTrue(cpu.error)
        for key in ["CLR", "1", "UP", "0"]:
            cpu.press(key)
            self.assertFalse(cpu.error)
        cpu.press("/")
        self.assertTrue(cpu.error)
        self.assertEqual(cpu.core.display("Y"), "+9.999999999  +99")
        cpu.press("CLRX")
        self.assertFalse(cpu.error)

    def test_log_domain_path(self):
        self.assertEqual(keys("0 LN").core.display("X"), "-9.999999999  +99")
