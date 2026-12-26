"""Compare the freestanding browser CPU against the original Python model."""

import ctypes as ct
from importlib.util import find_spec
from pathlib import Path
import random
from shutil import which
import subprocess
import sys
from tempfile import TemporaryDirectory
import unittest

from hp9100b.machine import MAIN, Machine, Unmapped
from hp9100b.programs import KEYBOARD
from hp9100b.qualifiers import met
from hp9100b.rom import addr, label
from hp9100b.rope import ROPE


TESTS = Path(__file__).resolve().parent
WASM = TESTS.parent / "web" / "wasm"
DIAGNOSTIC = TESTS / "wasm_diagnostic.c"
CARD = TESTS / "09100-76501.oct"
PINS = ("yrun yrad yfxd ykdn ycha ycod ygnps yskic ycps ndsp ndgo npse "
        "ysst yssr ysss lnrun").split()
REGISTERS = "control b c w f e key wheel".split()


class Native(ct.Structure):
    _fields_ = [
        ("ticks", ct.c_uint64), ("pc", ct.c_uint16),
        *((name, ct.c_uint8) for name in REGISTERS),
        ("branch", ct.c_uint8), ("error", ct.c_bool),
        *((name, ct.c_bool) for name in PINS),
        ("core", ct.c_uint8 * 640), ("word", ct.c_uint16),
        ("override_yskd", ct.c_bool), ("yskd", ct.c_bool),
    ]


@unittest.skipUnless(which("cc"), "native C compiler unavailable")
class MachineTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        temp = TemporaryDirectory()
        cls.addClassCleanup(temp.cleanup)
        path = Path(temp.name)
        subprocess.run([sys.executable, WASM / "generate_rom.py", path], check=True)
        library = path / "machine.so"
        subprocess.run(["cc", "-std=c99", "-O2", "-fPIC", "-shared", "-Wall", "-Wextra",
                        "-Werror", "-I", WASM, "-I", path, WASM / "machine.c", DIAGNOSTIC,
                        "-o", library], check=True)
        cls.lib = ct.CDLL(str(library))
        if cls.lib.machine_size() != ct.sizeof(Native):
            raise AssertionError("Update the Native layout to match machine.h")
        cls.lib.machine_init.restype = cls.lib.machine_message.restype = None
        cls.lib.core_read.restype = ct.c_uint8
        cls.lib.core_write.restype = None
        cls.lib.diagnostic_ticks.restype = ct.c_uint64
        cls.lib.diagnostic_card.restype = ct.c_void_p

    def setUp(self):
        self.cpu = Native()
        self.lib.machine_init(ct.byref(self.cpu))

    def test_metadata(self):
        def strings(name, n):
            return (ct.c_char_p * n).in_dll(self.lib, name)

        self.assertEqual({s.decode(): i for i, s in enumerate(strings("key_names", 64))},
                         KEYBOARD)
        tests, signals = strings("main_tests", 512), strings("main_signals", 512)
        for pc, word in MAIN.items():
            self.assertEqual(tests[pc].decode(), word.test)
            self.assertEqual(signals[pc].decode().split(), list(word.signals))
        lines = strings("control_lines", 64)
        for u, signals in ROPE.items():
            self.assertEqual(lines[u].decode().split(), list(signals))

    def test_all_core_addresses(self):
        ref = Machine().core
        native = ct.byref(self.cpu)
        for w in range(64):
            for c in range(32):
                for f52 in (0, 1):
                    value = (29 * w + 17 * c + f52) % 64
                    ref.write(w, c, value, f52)
                    self.lib.core_write(native, w, c, value, f52)
        self.assertEqual(bytes(self.cpu.core), ref.snapshot())
        for w in range(64):
            for c in range(32):
                for f52 in (0, 1):
                    self.assertEqual(self.lib.core_read(native, w, c, f52), ref.read(w, c, f52))

    def compare_clock(self, ref):
        cpu = self.cpu
        branch = cpu.branch
        if ref.control == 0:
            test = MAIN[ref.pc].test
            if test == "-" or ref.pins.get("LNRUN"):
                branch = 0
            elif test.startswith("@"):
                branch = 1
            else:
                branch = next((i for i, term in enumerate(test.split("+"), 1)
                               if met(ref, term)), 0)
        status = self.lib.machine_tick(ct.byref(cpu))
        try:
            ref.tick()
        except (Unmapped, KeyError) as exc:
            self.assertNotEqual(status, 0)
            message = ct.create_string_buffer(96)
            self.lib.machine_message(ct.byref(cpu), status, message)
            self.assertEqual(message.value.decode(), str(exc))
            return False
        self.assertEqual(status, 0)
        self.assertEqual(cpu.branch, branch)
        for key in (*REGISTERS, "pc", "ticks", "error"):
            self.assertEqual(getattr(cpu, key), getattr(ref, key), key)
        self.assertEqual(bytes(cpu.core), ref.core.snapshot())
        return True

    def test_startup_and_refresh(self):
        ref = Machine()
        for _ in range(10000):
            self.compare_clock(ref)
            if not ref.control and ref.pc == addr("0301"):
                return
        self.fail("No keyboard poll")

    def test_external_control_inputs(self):
        for pin in ("yssr", "ysss"):
            ref = Machine(pc=addr("0001"), control=0)
            self.lib.machine_init(ct.byref(self.cpu))
            self.cpu.pc, self.cpu.control = ref.pc, ref.control
            ref.pins["LNRUN"] = self.cpu.lnrun = True
            self.compare_clock(ref)
            self.compare_clock(ref)
            ref.pins["YSST"] = self.cpu.ysst = True
            self.compare_clock(ref)
            self.compare_clock(ref)
            self.assertEqual(ref.control, 0o53)
            ref.pins[pin.upper()] = True
            setattr(self.cpu, pin, True)
            self.compare_clock(ref)

    def test_all_instruction_words(self):
        # Exercise each PCB selection and its following rope clocks. Include
        # non-BCD digits, inhibit paths, and aliased W and C addresses.
        rng = random.Random(9100)
        for pc in MAIN:
            for case in range(6):
                with self.subTest(pc=label(pc), case=case):
                    ref = Machine(pc=pc, control=0)
                    cpu = self.cpu = Native(pc=pc, error=True)
                    for name, width in zip(("b", "c", "w", "f", "e", "key", "wheel"),
                                           (64, 32, 64, 32, 16, 64, 10)):
                        value = (0, width - 1, rng.randrange(width))[min(case, 2)]
                        setattr(cpu, name, value)
                        setattr(ref, name, value)
                    for pin in PINS:
                        value = pin != "lnrun" and bool(rng.randrange(2))
                        setattr(cpu, pin, value)
                        ref.pins[pin.upper()] = value
                    if case == 5:
                        cpu.override_yskd = True
                        ref.pins["YSKD"] = cpu.yskd = not cpu.ykdn
                    ref.core.write(ref.w, ref.c, rng.randrange(64), (ref.f >> 2) & 1)
                    cpu.core[:] = ref.core.snapshot()
                    for _ in range(16):
                        if not self.compare_clock(ref) or not ref.control:
                            break

    def test_rom_fields_and_unmapped_messages(self):
        for u, size in [(0o24, 512), (0o61, 512), (0o34, 256), (0o35, 256), (0o66, 64)]:
            for pc in range(size):
                with self.subTest(pc=label(pc), control=f"{u:02o}"):
                    self.lib.machine_init(ct.byref(self.cpu))
                    self.cpu.control = u
                    self.cpu.pc = pc
                    self.compare_clock(Machine(control=u, pc=pc))

    def test_service_diagnostic(self):
        card = bytes(int(code, 8) for code in CARD.read_text().split())
        self.assertEqual(len(card), 392)
        ct.memmove(self.lib.diagnostic_card(), card, len(card))
        self.assertEqual(self.lib.diagnostic(), 0, "failed line in wasm_diagnostic.c")
        self.assertEqual(self.lib.diagnostic_ticks(), 42_016_531)


@unittest.skipUnless(find_spec("ziglang") and which("node"), "requires ziglang and Node")
class WasmTests(unittest.TestCase):
    def test_service_diagnostic(self):
        from web.wasm import build, generate_rom

        with TemporaryDirectory() as directory:
            output = Path(directory)
            build.compile_module("diagnostic", generate_rom.generate, "machine.c",
                                 DIAGNOSTIC, "-Wl,--export=diagnostic_card",
                                 "-Wl,--export=diagnostic", "-Wl,--export=diagnostic_ticks",
                                 output_dir=output)
            subprocess.run(["node", "--input-type=module", "-", output / "diagnostic.wasm", CARD],
                           check=True, text=True, input=r"""
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
const {instance} = await WebAssembly.instantiate(readFileSync(process.argv[2]))
const cpu = instance.exports
const bytes = readFileSync(process.argv[3], 'utf8').trim().split(/\s+/).map(n => parseInt(n, 8))
new Uint8Array(cpu.memory.buffer, cpu.diagnostic_card(), 392).set(bytes)
assert.equal(cpu.diagnostic(), 0, 'failed line in wasm_diagnostic.c')
assert.equal(cpu.diagnostic_ticks(), 42016531n)
""")


if __name__ == "__main__":
    unittest.main()
