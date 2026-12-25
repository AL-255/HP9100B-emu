import json
import unittest
from unittest.mock import patch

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
