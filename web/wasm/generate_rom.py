"""Emit the browser CPU's read-only tables from the Python emulator.

Run python3 web/wasm/generate_rom.py web/dist/gen before compiling machine.c.
All addresses in the generated tables are packed primary/secondary pairs.
"""

import json
from pathlib import Path
import re
import sys

sys.path.insert(0, str(Path(__file__).resolve().parents[2]))

from hp9100b import bcd, memory, qualifiers, rom
from hp9100b.machine import CALLS, MAIN, NEXT, Machine
from hp9100b.programs import CODES, KEYBOARD, PROGRAMS
from hp9100b.rope import LINES, ROPE


def array(out, declaration, items, width=16):
    values = list(map(str, items))
    print(f"{declaration}[{len(values)}] = {{", file=out)
    for i in range(0, len(values), width):
        print("    " + ", ".join(values[i:i+width]) + ",", file=out)
    print("};\n", file=out)


def text_table(out, name, items):
    array(out, f"const char *const {name}",
          ("0" if item is None else json.dumps(item) for item in items), 4)


def condition(name):
    """Use the original comparators as truth tables for B and C digits."""
    if name in qualifiers._PINS:
        return f"m->{name.lower()}"
    bit = re.fullmatch(r"Y?([FE])([0-57])([0-5])", name)
    if bit:
        polarity, group, index = bit.groups()
        reg = {"0": "(m->pc >> 4)", "1": "m->pc", "2": "m->b", "3": "m->c",
               "4": "m->w", "5": "m->f", "7": "m->e"}[group]
        return ("!" if polarity == "E" else "") + f"({reg} & {1 << int(index)})"
    if name.startswith("YB") or name in {"YDZR", "YDNE", "YSIN", "YEZR",
                                        "YENE", "YGZR", "YMSD", "YLSD"}:
        reg = "b" if name.startswith("YB") else "c"
        mask = sum(1 << n for n in range(16)
                   if qualifiers.met(Machine(**{reg: n}), name))
        return f"(0x{mask:04x}u >> (m->{reg} & 15)) & 1"
    # Multi-register products from qualifiers.py. The front panel wires
    # YSKD to YKDN. Match the full B register where the mode bits matter.
    return {
        "YSPR": "m->b == 051",
        "YSQB": "m->yfxd && (m->f & 1)",
        "YSQC": "(m->b & 023) == 022",
        "YSQD": "m->yfxd && !(m->b & 15)",
        "YSQH": "(m->override_yskd ? m->yskd : m->ykdn) && !(m->f & 020)",
        "YSQK": "m->ycps && m->ndgo && (m->w & 1)",
        "YSQL": "(m->b & 037) == 1 && (!(m->pc & 1) || (m->b & 040))",
        "YSQN": "(m->npse && (m->pc & 8)) || (m->b & 15) <= 8",
    }[name]


def pcb(out):
    words = [MAIN[i] for i in range(512)]
    text_table(out, "main_tests", (w.test for w in words))
    text_table(out, "main_signals", (" ".join(w.signals) for w in words))
    tests = sorted({w.test for w in words if w.test not in CALLS and w.test != "-"})
    print("static int select_branch(const Machine *m, int test) {\n    switch (test) {", file=out)
    for index, test in enumerate(tests, 1):
        # Keep the first true term for charts with consecutive diamonds.
        terms = "".join(f"({condition(term)}) ? {n} : "
                        for n, term in enumerate(test.split("+"), 1))
        print(f"    case {index}: return {terms}0; /* {test} */", file=out)
    print("    default: return 0;\n    }\n}\n", file=out)

    # Pack one byte each for B, C, W and F. Explicit complements drive
    # both JK inputs. C's high address bit is a separate flip-flop.
    pcb_words, operations = [], []
    for w in words:
        j = k = 0
        first = len(operations)
        for signal in w.signals:
            if signal[0] in "JKC":
                mask = 1 << (8 * (int(signal[1]) - 2) + int(signal[2]))
                if signal[0] in "JC":
                    j |= mask
                if signal[0] in "KC":
                    k |= mask
            else:
                operations.append("OP_" + signal)
        operations.append("OP_END")
        test = 1 + tests.index(w.test) if w.test in tests else 0
        call = CALLS.get(w.test, 0)
        pcb_words.append(f"{{{w.zero}, {w.one}, {first}, {w.inhibit}, {call}, {test}, "
                         f"0x{j:08x}u, 0x{k:08x}u}}")
    array(out, "static const uint8_t operations", operations, 8)
    array(out, "static const MainWord pcb", pcb_words, 1)


def rope(out):
    text_table(out, "control_lines", (" ".join(ROPE[u]) if u in ROPE else None
                                      for u in range(64)))
    for i, line in enumerate(LINES):
        print(f"#define L_{line} (1u << {i})", file=out)
    array(out, "static const uint32_t rope_lines",
          (" | ".join("L_" + line for line in ROPE.get(u, ())) or "0"
           for u in range(64)), 1)
    array(out, "static const uint8_t successor", (NEXT.get(u, 0) for u in range(64)))


def fields(out):
    keys = {code: name for name, code in KEYBOARD.items()}
    text_table(out, "key_names", (keys[i] for i in range(64)))
    vectors = dict(rom.VECTORS)
    program = {}
    for pc, text in PROGRAMS.items():
        if text in CODES:
            program[pc] = CODES[text]
        elif text.startswith("RTN ") or pc == rom.addr("3700"):
            program[pc] = 64 | (rom.addr(text.removeprefix("RTN ")) & 63)
        if text.isdigit() and len(text) == 4:
            vectors[pc] = rom.addr(text)
    constants = {pc: digit | {1: 0, 2: 48, 3: 32, 16: 16}[run]
                 for pc, (digit, run) in rom.CONSTANTS.items()}
    for name, table, ctype in (("program", program, "int8_t"),
                               ("vectors", vectors, "int16_t"),
                               ("constants", constants, "int8_t"),
                               ("indirect", rom.INDIRECT, "int16_t")):
        array(out, f"static const {ctype} {name}", (table.get(i, -1) for i in range(512)))

    segments = []
    for pc in range(64):
        if pc in (rom.addr("0217"), rom.addr("0317")):
            segments.append(bcd.SEGMENT_BLANK[pc >> 4 & 1])
        else:
            try:
                segments.append(bcd.segments(pc & 15, bool(pc & 16)))
            except KeyError:
                segments.append(-1)
    array(out, "static const int8_t segments", segments)
    for op in (bcd.increment, bcd.decrement, bcd.complement):
        array(out, f"static const uint8_t {op.__name__}", map(op, range(16)))


def core(out):
    # Store cells in the order sent to the debugger. Address aliases come
    # from the same physical decoder as the reference implementation.
    bases = {memory._index(memory.WORDS[name], 0, 0): 16 * i
             for i, name in enumerate(memory._SNAPSHOT_WORDS)}
    array(out, "static const uint16_t core_base",
          (bases[memory._index(w, 0, 0)] for w in range(64)))
    array(out, "static const uint8_t core_column",
          (memory._index(0, c, 0) % 16 for c in range(16)))


def generate(destination):
    destination.mkdir(parents=True, exist_ok=True)
    with (destination / "rom.inc").open("w", encoding="ascii") as out:
        print("/* Generated by web/wasm/generate_rom.py. */", file=out)
        pcb(out)
        rope(out)
        fields(out)
        core(out)


if __name__ == "__main__":
    generate(Path(sys.argv[1]))
