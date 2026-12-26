"""Compare the built worker backend to the Python front panel, action by action."""

import json
from pathlib import Path
from shutil import which
import subprocess
import unittest

from hp9100b.programs import KEYBOARD
from web.controller import Controller

ROOT = Path(__file__).resolve().parents[1]
WASM = ROOT / "web/dist/simulator.wasm"
NODE = """
import {readFileSync} from 'node:fs'
import {createSimulator} from './web/simulator.js'
const module = new WebAssembly.Module(readFileSync(process.argv[1]))
const {limit,actions} = JSON.parse(readFileSync(0,'utf8'))
const send = createSimulator(module,limit)
const probe = createSimulator(module,limit)
probe({type:'debug',enabled:true})
probe({type:'key',id:'3'})
process.stdout.write(JSON.stringify(actions.map(send)))
"""


def keys(names):
    return [dict(type="key", id=name) for name in names.split()]


def change(name, value):
    return dict(type="change", id=name, value=value)


def step(level, count=1):
    return dict(type="step", level=level, count=count)


def learn(sequence):
    return [*keys("END"), change("mode", False), *keys(sequence),
            change("mode", True), *keys("END")]


DEBUG = dict(type="debug", enabled=True)
EXIT = dict(type="debug", enabled=False)
FINISH = dict(type="finish")
RESUME = dict(type="resume")
RESET = dict(type="reset")
INIT = dict(type="init")


@unittest.skipUnless(WASM.exists() and which("node"), "requires Node and web/dist/simulator.wasm")
class WasmControllerTests(unittest.TestCase):
    def compare(self, actions, limit=20):
        """Compare full snapshots, including live core, signal lists and ordered paths."""
        result = subprocess.run(
            ["node", "--input-type=module", "-e", NODE, str(WASM)], cwd=ROOT,
            input=json.dumps(dict(limit=limit, actions=actions)),
            text=True, stdout=subprocess.PIPE, check=True
        )
        actual = json.loads(result.stdout)
        self.assertEqual(len(actual), len(actions))
        reference = Controller(limit)
        for i, (request, snapshot) in enumerate(zip(actions, actual)):
            expected = json.loads(reference.dispatch(json.dumps(request)))
            self.assertEqual(snapshot, expected, f"after action {i}: {request}")
        return actual

    def test_registers_display_and_switches(self):
        self.compare([
            INIT, *keys("2 UP 3 + CHS SQRT"), DEBUG, EXIT, RESET,
            *keys("5 STO 2 CLRX X<-() 2 DEC 9"),
            change("format", True), *(change("digits", n) for n in range(10)),
            change("power", False), *keys("3"), change("power", True), RESET,
            *keys("9 9 9 9 9 9 9 9 DEC 9 9 5"), change("format", True),
            change("digits", 1), RESET, *keys("1 EXP CHS 9 9"),
            change("format", True), change("digits", 9), DEBUG,
        ])

    def test_error_lamp_changes_before_the_display(self):
        # Board 9 latches IQC1 + IQS7 at 2017 and resets at 0003 on
        # the next key. Neither edge depends on a change in the CRT rows.
        states = self.compare([
            *keys("1 CHS"), DEBUG, *keys("SQRT"),
            step("control", 36), step("control"), FINISH,
            change("power", False), change("power", True),
            *keys("CLRX"), step("control", 3), step("control"),
        ], limit=36)
        before, lit, done, off, on, pressed, clearing, cleared = states[-8:]
        self.assertEqual(before["flow"]["main"], "2017")
        self.assertFalse(before["error"])
        self.assertTrue(lit["error"])
        self.assertEqual(before["rows"], lit["rows"])
        self.assertEqual(done["rows"][2], "+1.000000000  +00")
        self.assertTrue(done["error"])
        self.assertFalse(off["error"])
        self.assertTrue(on["error"] and pressed["error"] and clearing["error"])
        self.assertEqual(clearing["flow"]["main"], "0003")
        self.assertFalse(cleared["error"])
        self.assertEqual(clearing["rows"], cleared["rows"])

    def test_latch_open_read_and_mixed_batches(self):
        self.compare([
            DEBUG, *keys("7 8"), step("control", 107),
            change("format", True), change("digits", 1), step("main"),
            step("control", 20), step("main", 19), step("control", 21),
            step("main", 2500), step("control", 1000), FINISH,
            *keys("X<-()"), step("control"), FINISH, *keys("2"), EXIT,
            RESET, DEBUG, step("control", 9), change("mode", False),
            change("mode", True), EXIT, *keys("2"),
        ], limit=2500)

    def test_program_mode_and_mode_change_while_key_is_down(self):
        self.compare([
            DEBUG, *keys("7"), step("main"), change("mode", False),
            *keys("2"), *(step("main") for _ in range(30)), change("mode", True),
            change("mode", False), EXIT, *keys("UP 3 + STOP"),
            change("mode", True), *keys("END STEP CONT"), DEBUG,
            change("mode", False), *keys("PRINT"), FINISH, *keys("FMT"), FINISH,
        ])

    def test_all_keyboard_codes_in_program_mode(self):
        actions = [change("mode", False), DEBUG]
        for name in KEYBOARD:
            actions.extend([dict(type="key", id=name), FINISH])
        self.compare(actions)

    def test_rom_subroutines_and_branches(self):
        states = self.compare([
            *keys("3 5"), DEBUG, *keys("SIN"),
            step("control", 32000), step("main", 16000), FINISH, RESUME, RESUME,
            change("angle", True), *keys("COS"), step("main", 32000), FINISH, RESUME, RESUME,
            EXIT, *keys("2 SQRT UP 3 /"), DEBUG,
        ], limit=32000)
        self.assertFalse(any(s["busy"] for s in states))

    def test_sliced_program_reaches_stored_stop(self):
        # Two successive sines in degrees take over 500,000 clocks.
        states = self.compare([*learn("1 SIN SIN STOP"), *keys("CONT")] + [RESUME] * 7)
        slices = states[-8:]
        self.assertTrue(all(s["running"] and not s["message"] for s in slices[:-1]))
        for a, b in zip(slices, slices[1:-1]):
            self.assertEqual(b["ticks"] - a["ticks"], 65536)
        end = slices[-1]
        self.assertFalse(end["running"])
        self.assertFalse(end["message"])
        self.assertEqual(end["ticks"], 577006)
        self.assertEqual(end["rows"][2], "+3.046019500  -04")

    def test_stop_interrupts_a_loop_past_half_a_million_clocks(self):
        states = self.compare([
            *learn("1 + GOTO 0 0"), DEBUG, *keys("CONT"), step("control", 500001),
            *keys("8 STOP"), FINISH, EXIT,
        ], limit=500001)
        start, loop, rejected, stop, end, closed = states[-6:]
        self.assertEqual(loop["ticks"] - start["ticks"], 500001)
        self.assertEqual(loop["flow"]["key"], "CONT")
        self.assertTrue(rejected["busy"])
        self.assertFalse(stop["busy"])
        self.assertFalse(stop["message"])
        self.assertEqual(stop["flow"]["registers"]["key"], KEYBOARD["STOP"])
        # The ROM samples the physical STOP twice at LL12, then finishes
        # the current program step before returning to the keyboard poll.
        self.assertEqual(end["ticks"] - stop["ticks"], 425)
        self.assertFalse(end["running"])
        self.assertIsNone(end["flow"]["key"])
        self.assertEqual(end["flow"]["main"], "0301")
        self.assertEqual(end["rows"][1:], ["+2.99  +02", "+1.  +00"])
        self.assertEqual(closed["rows"], end["rows"])
        self.assertIsNone(closed["flow"])

    def test_inspect_and_resume_an_active_program(self):
        states = self.compare([
            *learn("1 + GOTO 0 0"), *keys("STEP CONT"), DEBUG, RESUME,
            step("control"), FINISH, RESUME, EXIT, RESUME, *keys("STOP"), RESUME,
        ])
        single, run, paused, stale, tick = states[-11:-6]
        finish, resumed, closed, again, stop, end = states[-6:]
        self.assertEqual(single["rows"][2], "+1.  +00")
        self.assertFalse(single["running"])
        self.assertTrue(run["running"])
        self.assertFalse(paused["running"])
        self.assertEqual(paused["ticks"], run["ticks"])
        self.assertEqual(stale, paused)  # A queued resume cannot undo a pause.
        self.assertEqual(tick["ticks"], run["ticks"] + 1)
        self.assertTrue(finish["running"])
        self.assertEqual(resumed["ticks"] - finish["ticks"], 65536)
        self.assertIsNone(closed["flow"])
        self.assertTrue(again["running"])
        self.assertFalse(stop["busy"])
        self.assertFalse(end["running"])
        self.assertFalse(end["message"])

    def test_power_interlock_and_switch_to_program_during_cont(self):
        states = self.compare([
            *learn("1 + GOTO 0 0"), DEBUG, *keys("CONT"), change("power", False),
            *keys("STOP"), FINISH, RESUME, change("power", True), RESUME,
            change("mode", False),
        ])
        off, rejected, finish, suspended, on, active, program = states[-7:]
        self.assertTrue(rejected["busy"])
        self.assertFalse(finish["running"])
        self.assertEqual(suspended["ticks"], off["ticks"])
        self.assertTrue(on["running"])
        self.assertEqual(active["ticks"] - on["ticks"], 65536)
        self.assertFalse(program["running"])
        self.assertIsNone(program["flow"]["key"])
        self.assertFalse(program["settings"]["mode"])

    def test_stop_does_not_interrupt_ordinary_or_learned_keys(self):
        states = self.compare([
            DEBUG, *keys("7 STOP"), FINISH, change("mode", False),
            *keys("CONT STOP"), FINISH, EXIT,
        ])
        self.assertTrue(states[2]["busy"])
        self.assertTrue(states[6]["busy"])

    def test_invalid_actions(self):
        self.compare([
            INIT, None, {}, dict(type="key"), dict(type="debug", enabled=1),
            dict(type="change", id="mode"), step("unknown"), step("control"),
            *keys("ENTER RECORD PRINT FMT LN10 unknown"), *keys("7\0invalid"),
            change("digits", True), change("digits", -1), change("digits", 10),
            change("power", 1), change("bad", False), RESET, DEBUG,
            *(step("control", n) for n in (0, 22, -1, True, 1.5, "2", None, 1 << 32)),
            dict(type="step", level="main"), step("control", 21), INIT,
        ], limit=21)
