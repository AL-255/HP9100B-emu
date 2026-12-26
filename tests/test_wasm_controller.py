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


DEBUG = dict(type="debug", enabled=True)
EXIT = dict(type="debug", enabled=False)
FINISH = dict(type="finish")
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
        self.compare([
            *keys("3 5"), DEBUG, *keys("SIN"),
            step("control", 32000), step("main", 16000), FINISH,
            change("angle", True), *keys("COS"), step("main", 32000), FINISH,
            EXIT, *keys("2 SQRT UP 3 /"), DEBUG,
        ], limit=32000)

    def test_timeout_discards_paths_and_restores_checkpoint(self):
        self.compare([
            *keys("7"), DEBUG, *keys("CONT"), step("control", 20),
            change("digits", 6), step("control", 500000), INIT,
            *keys("8"), FINISH, EXIT, *keys("CONT"), DEBUG,
        ], limit=1 << 24)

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
