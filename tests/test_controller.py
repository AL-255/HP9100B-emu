import json
import unittest
from unittest.mock import patch

from hp9100b.rom import addr
from web.controller import Controller


class PanelTests(unittest.TestCase):
    def setUp(self):
        self.panel = Controller()

    def send(self, kind, **fields):
        return json.loads(self.panel.dispatch(json.dumps(dict(type=kind, **fields))))

    def keys(self, sequence):
        for key in sequence.split():
            result = self.send("key", id=key)
            self.assertEqual(result["message"], "")
        return result

    def test_registers_and_reset(self):
        initial = self.send("init")
        self.assertEqual(initial["settings"], dict(angle=False, format=False, power=True,
                                                  mode=True, digits=2))
        after = self.keys("2 UP 3 +")
        self.assertEqual(after["rows"], ["+0.000000000  +00", "+5.  +00", "+3.  +00"])
        self.assertGreater(after["ticks"], initial["ticks"])
        self.assertTrue(self.keys("CHS SQRT")["error"])
        self.assertEqual(self.send("reset"), initial)

    def test_storage_and_power(self):
        state = self.keys("5 STO 2 CLRX")
        self.assertEqual(self.send("change", id="power", value=False)["rows"], [""] * 3)
        self.assertTrue(self.send("key", id="9")["message"])
        self.assertEqual(self.send("change", id="power", value=True), state)
        self.assertEqual(self.keys("X<-() 2")["rows"][2], "+5.  +00")

    def test_fixed_point_rounds_only_on_display(self):
        state = self.keys("5 DEC 9")
        self.assertEqual(self.send("change", id="format", value=True)["rows"][2], "+5.90")
        self.assertEqual(self.send("change", id="digits", value=0)["rows"][2], "+6.")
        self.assertEqual(self.send("change", id="format", value=False)["rows"], state["rows"])

    def test_decimal_wheel_transfer_in_sdsp(self):
        self.send("change", id="format", value=True)
        cpu = self.panel.cpu
        for places in range(10):
            with self.subTest(places=places):
                self.send("change", id="digits", value=places)
                cpu.run_until(addr("0114"))  # ITDC at zero exponent
                cpu.run_until(addr("0106"))
                self.assertEqual(cpu.c, 9 - places)

    def test_fixed_point_preserves_requested_precision_or_floats(self):
        floating = self.keys("1 2 3")["rows"][2]
        self.send("change", id="format", value=True)
        self.assertEqual(self.send("change", id="digits", value=7)["rows"][2], "+123.0000000")
        self.assertEqual(self.send("change", id="digits", value=8)["rows"][2], floating)

    def test_program_disables_fixed_point_until_run(self):
        floating = self.keys("1 2 3")["rows"][2]
        self.send("change", id="format", value=True)
        program = self.send("change", id="mode", value=False)
        self.assertFalse(self.panel.cpu.pins["YFXD"])
        self.assertEqual(program["rows"][2], floating)
        self.assertEqual(self.send("change", id="mode", value=True)["rows"][2], "+123.00")
        self.assertTrue(self.panel.cpu.pins["YFXD"])

    def test_fixed_point_carry_can_exceed_ten_positions(self):
        # 99999999.995 rounds to 100000000.00, one position too wide.
        floating = self.keys("9 9 9 9 9 9 9 9 DEC 9 9 5")["rows"][2]
        self.assertEqual(self.send("change", id="format", value=True)["rows"][2], floating)
        self.assertEqual(self.send("change", id="digits", value=1)["rows"][2], "+100000000.0")

    def test_radians(self):
        self.send("change", id="angle", value=True)
        self.assertEqual(self.keys("0 DEC 5 COS")["rows"][2], "+8.775825618  -01")

    def test_learn_step_and_continue(self):
        self.send("change", id="mode", value=False)
        self.assertEqual(self.keys("2 UP 3 + STOP")["rows"][0], "+0.5          00")
        self.send("change", id="mode", value=True)
        self.keys("END")
        self.assertEqual(self.send("change", id="mode", value=False)["rows"][0], "+0.0          02")
        self.assertEqual(self.keys("STEP")["rows"][0], "+0.1          27")
        self.send("change", id="mode", value=True)
        self.assertEqual(self.keys("END STEP")["rows"][2], "+2.  +00")
        self.assertEqual(self.keys("CONT")["rows"][1], "+5.  +00")

    def test_rejected_actions_do_not_change_machine(self):
        initial = self.keys("7")
        for key in ("ENTER", "RECORD", "PRINT", "FMT", "LN10", "unknown"):
            self.assertTrue(self.send("key", id=key)["message"])
        for name, value in [("digits", 10), ("digits", True), ("power", 1), ("bad", False)]:
            self.assertTrue(self.send("change", id=name, value=value)["message"])
        self.assertTrue(json.loads(self.panel.dispatch("{"))["message"])
        with patch("web.controller.Machine.press", side_effect=TimeoutError):
            self.assertTrue(self.send("key", id="CONT")["message"])
        self.assertEqual(self.send("init"), initial)
