import unittest
from hp9100b.machine import Machine
from hp9100b.programs import CODES


def learn(sequence):
    cpu = Machine()
    cpu.press("CLR")
    cpu.press("END")
    cpu.pins["YRUN"] = False
    for key in sequence.split():
        cpu.press(key)
    cpu.pins["YRUN"] = True
    cpu.press("END")
    return cpu


class StoredProgramTests(unittest.TestCase):
    def test_step_then_continue(self):
        seq = "2 UP 3 + STOP"
        cpu = learn(seq)
        start = cpu.core.read_register("+0")
        self.assertEqual(start[:5], tuple(CODES[key] for key in seq.split()))
        cpu.press("STEP")
        self.assertEqual(cpu.core.display("X"), "+2.  +00")
        self.assertEqual(cpu.core.read(0o25, 16, 1), 1)
        cpu.press("CONT")
        self.assertEqual(cpu.core.display("Y"), "+5.  +00")
        self.assertEqual(cpu.core.read(0o25, 16, 1), 5)
        self.assertEqual(cpu.core.read_register("+0"), start)

    def test_cross_word(self):
        cpu = learn("1 UP 2 + 3 + 4 + 5 + 6 + 7 + 8 + 9 + END")
        self.assertEqual(cpu.core.read_register("+1")[:4], (8, 0o33, 9, 0o33))
        cpu.press("CONT")
        self.assertEqual(cpu.core.display("Y"), "+4.5  +01")

    def test_default_page_in_subroutine_call(self):
        cpu = Machine()
        for key in "END GOTO - 0 0 GOTO SUBRTN 3 3".split():
            cpu.press(key)
        self.assertEqual(cpu.core.read(0o25, 16) & 31, 0o23)
