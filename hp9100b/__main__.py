"""Command-line keyboard and clock monitor for the HP 9100B."""

import argparse
import sys

from .machine import MAIN, Machine, Unmapped
from .programs import KEYBOARD
from .rope import ROPE


class Monitor(Machine):
    def tick(self):
        lines = " ".join(ROPE[self.control])
        if self.control == 0:
            word = MAIN[self.pc]
            lines += f" | {word.test} {' '.join(word.signals)}"
        print(self, lines, file=sys.stderr)
        super().tick()


def expand(tokens):
    for token in tokens:
        if token in KEYBOARD:
            yield token
        elif token.upper() in KEYBOARD:
            yield token.upper()
        elif token and all(ch in ".0123456789" for ch in token):
            for ch in token:
                yield "DEC" if ch == "." else ch
        else:
            raise ValueError(f"unknown key {token!r}, see --keys")


def main(argv=None):
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("keys", nargs="*", metavar="KEY",
                        help="key mnemonic or digits with optional decimal point")
    parser.add_argument("--keys", dest="list_keys", action="store_true",
                        help="list six-bit key codes in octal")
    parser.add_argument("--trace", action="store_true",
                        help="write the state before each clock to stderr")
    parser.add_argument("--clocks", type=int, metavar="N",
                        help="run N clocks from power-up, without pressing keys")
    parser.add_argument("--rad", action="store_true", help="assert the radians switch")
    parser.add_argument("--program", action="store_true",
                        help="enter keys in PROGRAM mode, rewind with END and run with CONT")
    parser.add_argument("--limit", type=int, default=500_000, metavar="N",
                        help="maximum clocks per wait for a key or program (default 500000)")
    args = parser.parse_args(argv)
    if args.list_keys:
        for name, code in KEYBOARD.items():
            print(f"{code:02o} {name}")
        return
    cpu = Monitor() if args.trace else Machine()
    cpu.pins["YRAD"] = args.rad
    try:
        if args.clocks is not None:
            if args.keys or args.program or args.clocks < 0:
                parser.error("--clocks requires a nonnegative count and no keys")
            for _ in range(args.clocks):
                cpu.tick()
        else:
            sequence = list(expand(args.keys))
            cpu.press("CLR", args.limit)
            if args.program:
                cpu.press("END", args.limit)
                cpu.pins["YRUN"] = False
            for key in sequence:
                cpu.press(key, args.limit)
            if args.program:
                cpu.pins["YRUN"] = True
                cpu.press("END", args.limit)
                cpu.press("CONT", args.limit)
    except (ValueError, TimeoutError, Unmapped, KeyError) as exc:
        parser.exit(1, f"{exc}\nStopped at {cpu}\n")
    print(cpu)
    for name in "ZYX":
        print(name, cpu.core.display(name))
    if cpu.error:
        print("ERROR")


if __name__ == "__main__":
    main()
