"""Clock boundaries for the front panel's two levels of single stepping."""

import json
import unittest

from hp9100b.machine import Machine
from hp9100b.memory import WORDS
from hp9100b.programs import KEYBOARD
from hp9100b.rom import addr
from web.controller import Controller

BASE64 = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/"


def core_contents(cpu):
    """Include the two instant-access cells as well as the visible digits."""
    return {
        name: cpu.core.read_register(name) + (cpu.core.read(w, 16), cpu.core.read(w, 16, 1))
        for name, w in WORDS.items()
    }


class SteppingTests(unittest.TestCase):
    def setUp(self):
        self.panel = Controller()

    def send(self, kind, *, rejected=False, **fields):
        request = json.dumps(dict(type=kind, **fields))
        state = json.loads(self.panel.dispatch(request))
        self.assertEqual(bool(state["message"]), rejected, state["message"])
        return state

    def assert_key(self, name):
        cpu = self.panel.cpu
        self.assertEqual(cpu.key, KEYBOARD[name] if name else 0o77)
        self.assertEqual(cpu.pins["YKDN"], name is not None)
        self.assertEqual(cpu.pins["YSKIC"], name is None)

    def test_control_clocks_and_main_boundaries(self):
        start = self.send("debug", enabled=True)
        self.assertFalse(start["flow"]["active"])
        for delta, main, control in [(1, "0301", "42"), (2, "0001", "00"),
                                     (3, "0001", "40"), (4, "0001", "10")]:
            state = self.send("step", level="control")
            self.assertEqual(state["ticks"], start["ticks"] + delta)
            self.assertEqual(state["flow"]["main"], main)
            self.assertEqual(state["flow"]["control"], control)
        self.assertIn("IRDM", state["flow"]["lines"])
        # Finish the read already in progress. The next instruction loops
        # to the same address, so the PC alone cannot identify a new step.
        for delta in (6, 10):
            state = self.send("step", level="main")
            self.assertEqual(state["ticks"], start["ticks"] + delta)
            self.assertEqual(state["flow"]["main"], "0001")
            self.assertEqual(state["flow"]["control"], "00")

    def test_step_count_validation_and_single_step_shape(self):
        before = self.send("debug", enabled=True)
        for count in (0, -1, 21, True, 1.5, "2", None):
            with self.subTest(count=count):
                self.send("step", level="control", count=count, rejected=True)
                self.assertEqual(self.send("init"), before)
        state = self.send("step", level="control", count=1)
        self.assertEqual(state["ticks"], before["ticks"] + 1)
        self.assertNotIn("trail", state["flow"])
        self.assertNotIn("trail", self.send("step", level="main")["flow"])

    def test_worker_batch_limit_survives_reset(self):
        for invalid in (0, -1, True, 1.5, "100"):
            with self.assertRaises(ValueError):
                Controller(max_batch=invalid)
        self.panel = Controller(max_batch=21)
        self.send("reset")
        before = self.send("debug", enabled=True)
        self.send("step", level="control", count=22, max_batch=999, rejected=True)
        self.assertEqual(self.send("init"), before)
        small = self.send("step", level="control", count=20)["flow"]
        self.assertIn("trail", small)
        self.assertNotIn("edges", small)
        large = self.send("step", level="control", count=21)["flow"]
        self.assertIn("edges", large)
        self.assertNotIn("trail", large)
        self.assertNotIn("edges", self.send("init")["flow"])

    def test_large_batches_keep_distinct_edges_in_first_visit_order(self):
        self.panel = Controller(max_batch=2500)
        single = Controller()
        for kind, fields in [("debug", dict(enabled=True)), ("key", dict(id="7"))]:
            self.send(kind, **fields)
            last = json.loads(single.dispatch(json.dumps(dict(type=kind, **fields))))
        # First stop with a read open, then cross a poll and a full display pass.
        for level, count in [("control", 107), ("main", 2500), ("control", 1000)]:
            expected = dict(control=[], main=[])
            command = json.dumps(dict(type="step", level=level))
            for _ in range(count):
                start = last["flow"]
                last = json.loads(single.dispatch(command))
                end = last["flow"]
                if level == "control":
                    edge = [start["control"], end["control"], 0]
                    if edge not in expected["control"]:
                        expected["control"].append(edge)
                if end["control"] == "00":
                    edge = [start["main"], end["main"], end["branch"]]
                    if edge not in expected["main"]:
                        expected["main"].append(edge)
            result = self.send("step", level=level, count=count)
            edges = result["flow"].pop("edges")
            self.assertEqual(edges, expected)
            self.assertEqual(result, last)
            if level == "main":
                self.assertEqual(edges["control"], [])
                # Different outcomes can rejoin at the very same address.
                self.assertIn(["0203", "0007", 0], edges["main"])
                self.assertIn(["0203", "0007", 2], edges["main"])

    def test_mixed_batches_match_single_steps_across_keyboard_polls(self):
        for mode in (True, False):
            self.panel = Controller()
            single = Controller()
            for kind, fields in [("change", dict(id="mode", value=mode)),
                                 ("debug", dict(enabled=True)), ("key", dict(id="7"))]:
                self.send(kind, **fields)
                single.dispatch(json.dumps(dict(type=kind, **fields)))

            # Alternate complete instructions with partial control sequences.
            # This also exercises the consecutive 2603 visits in PROGRAM.
            polls = 0
            for i in range(256):
                level, count = [("main", 20), ("control", 7),
                                ("control", 20), ("main", 19)][i % 4]
                command = json.dumps(dict(type="step", level=level))
                expected = dict(control=[], main=[])
                for _ in range(count):
                    last = json.loads(single.dispatch(command))
                    flow = last["flow"]
                    if level == "control":
                        expected["control"].append([flow["control"], 0])
                    if flow["control"] == "00":
                        expected["main"].append([flow["main"], flow["branch"]])
                        polls += flow["main"] == "0301"
                result = self.send("step", level=level, count=count)
                self.assertEqual(result["flow"].pop("trail"), expected)
                self.assertEqual(result, last)
                if i == 0:
                    refused = self.send("key", id="8", rejected=True)
                    self.assertTrue(refused["busy"])
                    self.assertEqual(refused["flow"], flow)
                if polls >= 2:
                    break
            self.assertEqual(polls, 2)
            self.assertIsNone(result["flow"]["key"])
            self.assertEqual(self.send("finish"), json.loads(single.dispatch('{"type":"finish"}')))

    def test_control_batch_preserves_last_completed_display(self):
        self.send("debug", enabled=True)
        self.send("key", id="7")
        for _ in range(5):
            before = self.send("step", level="control", count=20)
        # Clock 104 writes X.D9. Clock 107 ends with the next read open.
        after = self.send("step", level="control", count=7)
        self.assertIn("IWTM", after["flow"]["lines"])
        self.assertNotEqual(before["rows"][2], after["rows"][2])
        self.assertEqual(after["rows"][2], "+7.  +00")
        self.assertEqual(self.send("change", id="format", value=True)["rows"][2], "+7.00")

    def test_failed_batch_rolls_back_without_trail(self):
        before = self.send("debug", enabled=True)
        self.send("key", id="7")
        self.panel._deadline = self.panel.cpu.ticks + 3
        result = self.send("step", level="control", count=20, rejected=True)
        self.assertIn("limit", result["message"].lower())
        self.assertEqual(result["flow"], before["flow"])
        self.assertEqual(self.send("init"), before)
        self.assert_key(None)

    def test_branch_is_sampled_before_rejoining_at_same_address(self):
        for flag in (0, 1):
            self.panel = Controller()
            self.panel.cpu.pc = self.panel._main = addr("0213")
            self.panel.cpu.f = flag
            self.send("debug", enabled=True)
            flow = self.send("step", level="main")["flow"]
            self.assertEqual(flow["main"], "0103")
            self.assertEqual(flow["branch"], flag)

    def test_separate_diamonds_in_an_or_test(self):
        for flags, branch in [(0, 0), (2, 1), (3, 1), (1, 2)]:
            self.panel = Controller()
            self.panel.cpu.pc = self.panel._main = addr("2711")
            self.panel.cpu.f = flags
            self.send("debug", enabled=True)
            flow = self.send("step", level="main")["flow"]
            self.assertEqual(flow["main"], "2404")
            self.assertEqual(flow["branch"], branch)

    def test_core_snapshot_includes_both_pages_and_instant_access(self):
        cpu = self.panel.cpu
        names = ["X", "Y", "Z", "T", "A", "P", "Yc", "Zc"]
        names.extend(page + digit for page in "+-" for digit in "0123456789abcdef")
        expected = []
        for i, name in enumerate(names):
            row = [(i + 3 * column) % 64 for column in range(16)]
            cpu.core.write_register(name, row[:14])
            cpu.core.write(WORDS[name], 16, row[14])
            cpu.core.write(WORDS[name], 16, row[15], 1)
            expected.extend(row)
        flow = self.send("debug", enabled=True)["flow"]
        self.assertEqual(len(flow["core"]), 640)
        self.assertEqual([BASE64.index(c) for c in flow["core"]], expected)
        self.assertEqual(flow["registers"], dict(b=cpu.b, c=cpu.c, w=cpu.w, f=cpu.f,
                                                e=cpu.e, key=0o77))

    def test_key_latches_before_the_first_clock(self):
        self.send("debug", enabled=True)
        latched = self.send("key", id="7")
        self.assertEqual(latched["flow"]["main"], "0301")
        self.assertEqual(latched["flow"]["control"], "00")
        self.assertEqual(latched["flow"]["key"], "7")
        self.assertEqual(latched["flow"]["registers"]["key"], KEYBOARD["7"])
        self.assertTrue(latched["flow"]["active"])
        self.assert_key("7")
        wait = self.send("key", id="8", rejected=True)
        self.assertTrue(wait["busy"])
        self.assertEqual(wait["message"], "previous key is still running, please wait")
        self.assertEqual(wait["flow"], latched["flow"])
        self.assertEqual(wait["ticks"], latched["ticks"])
        self.assertEqual(self.send("init"), latched)
        state = self.send("step", level="main")
        self.assertEqual(state["ticks"], latched["ticks"] + 2)
        self.assertEqual(state["flow"]["main"], "0003")
        self.assertEqual(self.panel.cpu.b, 7)
        self.assertEqual(state["flow"]["registers"]["b"], 7)
        self.assertEqual(state["flow"]["registers"]["key"], 0o77)
        self.assert_key(None)
        # The address lines advance before the current store completes.
        self.send("step", level="control")
        flow = self.send("step", level="control")["flow"]
        self.assertEqual((flow["main"], flow["pc"], flow["control"]), ("0003", "0010", "30"))
        self.assertIn("ISTO", flow["signals"])
        result = self.send("finish")
        self.assertEqual(result["rows"][2], "+7.  +00")
        self.assertEqual(result["flow"]["main"], "0301")
        self.assertFalse(result["flow"]["active"])
        self.assertIsNone(result["flow"]["key"])
        self.assertEqual(self.send("finish"), result)

    def test_exit_restores_a_destructively_read_cell(self):
        before = self.send("debug", enabled=True)
        cpu = self.panel.cpu
        saved = cpu.core.read(0, 0)
        self.assertNotEqual(saved, 0)
        # X.D0 holds the blank bit. Clearing it would display a stray zero.
        for _ in range(9):
            state = self.send("step", level="control")
            self.assertEqual(state["rows"], before["rows"])
        self.assertIn("IWTM", state["flow"]["lines"])
        self.assertEqual(cpu.core.read(0, 0), 0)
        self.assertEqual(cpu.b, saved)
        self.assertEqual(before["flow"]["core"][0], BASE64[saved])
        self.assertEqual(state["flow"]["core"][0], BASE64[0])
        self.assertEqual(state["flow"]["registers"]["b"], saved)
        state = self.send("debug", enabled=False)
        self.assertIsNone(state["flow"])
        self.assertEqual(self.panel.cpu.core.read(0, 0), saved)
        self.assertEqual((self.panel.cpu.control, self.panel.cpu.pc), (0, addr("0301")))
        self.assertEqual(self.send("key", id="2")["rows"][2], "+2.  +00")

    def test_switches_reformat_stable_digits_during_a_read(self):
        self.send("key", id="7")
        before = self.send("debug", enabled=True)
        cpu = self.panel.cpu
        # Stop after IRDM has cleared X.D9, with the 7 still in B.
        for _ in range(50):
            state = self.send("step", level="control")
            if cpu.core.read(0, 9) == 0:
                break
        self.assertEqual(cpu.b, 7)
        self.assertEqual(cpu.core.read(0, 9), 0)
        self.assertEqual(state["rows"], before["rows"])
        self.assertEqual(self.send("change", id="format", value=True)["rows"][2], "+7.00")
        self.assertEqual(self.send("change", id="digits", value=1)["rows"][2], "+7.0")
        program = self.send("change", id="mode", value=False)
        self.assertEqual(program["rows"][0], "+0.0          00")
        self.assertEqual(program["rows"][2], "+7.  +00")
        self.assertEqual(self.send("change", id="mode", value=True)["rows"][2], "+7.0")
        self.assertEqual(cpu.ticks, state["ticks"])
        self.assertEqual(cpu.core.read(0, 9), 0)
        self.send("step", level="control")
        self.assertEqual(cpu.core.read(0, 9), 7)

    def test_mode_switch_finishes_only_a_pending_key(self):
        self.send("debug", enabled=True)
        for key, mode in [("7", False), ("2", True)]:
            self.send("key", id=key)
            self.assertEqual(self.send("step", level="main")["flow"]["main"], "0003")
            state = self.send("change", id="mode", value=mode)
            self.assertFalse(state["flow"]["active"])
            self.assertEqual(state["rows"][2], "+7.  +00")
            self.assert_key(None)
        self.assertEqual(self.panel.cpu.core.read_register("+0")[:2], (2, 0))
        idle = self.send("step", level="control")
        changed = self.send("change", id="mode", value=False)
        self.assertEqual(changed["ticks"], idle["ticks"])
        self.assertEqual(changed["flow"], idle["flow"])

    def test_program_holds_the_key_for_two_visits_to_ll12(self):
        self.send("change", id="mode", value=False)
        self.send("debug", enabled=True)
        self.send("key", id="2")
        for _ in range(40):
            first = self.send("step", level="main")
            self.assert_key("2")
            if first["flow"]["main"] == "2603":
                break
        else:
            self.fail("PROGRAM did not reach LL12")
        second = self.send("step", level="main")
        self.assertEqual(second["flow"]["main"], "2603")
        self.assertEqual(second["ticks"], first["ticks"] + 2)
        self.assertEqual(self.panel.cpu.b, 2)
        self.assert_key(None)
        self.send("finish")
        for key in ("UP", "3", "+", "STOP"):
            self.send("key", id=key)
            self.send("step", level="control")
            self.send("finish")
        result = self.send("debug", enabled=False)
        self.assertEqual(result["rows"][0], "+0.5          00")
        self.assertEqual(result["ticks"], 47680)
        self.assertEqual(self.panel.cpu.core.read_register("+0")[:5], (2, 0o27, 3, 0o33, 0o41))
        normal = Machine()
        normal.press("CLR")
        normal.wheel = 2
        normal.pins["YRUN"] = False
        for key in "2 UP 3 + STOP".split():
            normal.press(key)
        self.assertEqual(self.panel.cpu.ticks, normal.ticks)
        self.assertEqual(core_contents(self.panel.cpu), core_contents(normal))

    def test_timeout_rolls_back_and_releases_the_keyboard(self):
        self.send("key", id="7")
        before = self.send("debug", enabled=True)
        memory = core_contents(self.panel.cpu)
        # With no STOP in program memory CONT exceeds the clock budget.
        self.send("key", id="CONT")
        self.send("step", level="main")
        result = self.send("finish", rejected=True)
        self.assertIn("limit", result["message"].lower())
        self.assertEqual(self.send("init"), before)
        self.assertEqual(core_contents(self.panel.cpu), memory)
        self.assert_key(None)
        self.send("key", id="8")
        self.assertEqual(self.send("finish")["rows"][2], "+7.8  +01")

    def test_timeout_during_exit_still_leaves_debug_mode(self):
        before = self.send("init")
        self.send("debug", enabled=True)
        self.send("key", id="7")
        self.panel._deadline = self.panel.cpu.ticks
        result = self.send("debug", enabled=False, rejected=True)
        self.assertIsNone(result["flow"])
        self.assertEqual(self.send("init"), before)
        self.assert_key(None)

    def test_normal_press_and_debug_exit_have_the_same_timing(self):
        # Counts from ordinary press() before key_cycle was introduced.
        for stepping in (False, True):
            with self.subTest(stepping=stepping):
                self.assertEqual(self.send("reset")["ticks"], 14335)
                for key, ticks in [("2", 21039), ("UP", 27998), ("3", 34698), ("+", 42261)]:
                    if stepping:
                        self.send("debug", enabled=True)
                    state = self.send("key", id=key)
                    if stepping:
                        self.send("step", level="control")
                        state = self.send("debug", enabled=False)
                    self.assertEqual(state["ticks"], ticks)
                    self.assertIsNone(state["flow"])
                    self.assert_key(None)
                self.assertEqual(state["rows"][1:], ["+5.  +00", "+3.  +00"])


if __name__ == "__main__":
    unittest.main()
