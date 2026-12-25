"""Run HP 09100-76501 (January 1971 service manual, Appendix B).

The fixture follows the printed Code columns on PDF pages 82–85, one
word per row. The unused final cell after END at -dc is padded with 00.
Run separately with python3 -m tests.diagnostic since it takes 42M clocks.
"""

from pathlib import Path
from hp9100b.memory import WORDS
from hp9100b.machine import Machine, addr


def diagnostic():
    """Load the two card sides directly, without simulating a card reader."""
    cpu = Machine()
    cpu.pins["YRAD"] = True
    cpu.press("CLR")
    cpu.press("END")
    rows = Path(__file__).with_name("09100-76501.oct").read_text().splitlines()
    names = [sign + name for sign in "+-" for name in "0123456789abcd"]
    for name, row in zip(names, rows, strict=True):
        cpu.core.write_register(name, [int(n, 8) for n in row.split()])
    cpu.press("CONT", limit=8_000_000)
    return cpu


def next_pause(cpu):
    """Pulse YCPS at the end of each line, allowing SDIR to count down."""
    pc = cpu.core.read(WORDS["+5"], 16, 1)
    for _ in range(32):
        cpu.tick()
        cpu.run_until(addr("0110"))
        cpu.pins["YCPS"] = True
        cpu.tick()
        cpu.pins["YCPS"] = False
        cpu.run_until(addr("0301"), limit=8_000_000)
        if cpu.core.read(WORDS["+5"], 16, 1) != pc:
            return
    raise TimeoutError(f"no progress during PAUSE at {cpu}")


def check_cycle():
    cpu = diagnostic()
    # Three consecutive PAUSE instructions at -b6 through -b8. Check
    # all three positions, then check the wrap from nine back to zero.
    for index in range(31):
        if index:
            next_pause(cpu)
        n = str(index // 3 % 10)
        registers = tuple(cpu.core.display(name) for name in "ZYX")
        expected_y = f"+{n}.{n * 9}  +{n * 2}"
        dashes = "--.---------  ---"
        if registers != (dashes, expected_y, dashes):
            raise AssertionError(f"expected digit {n}, got {registers} at {cpu}")
        pointer = tuple(cpu.core.read(WORDS["+5"], 16, bit) for bit in (0, 1))
        if pointer != (0o34, 0o27 + index % 3):
            raise AssertionError(f"unexpected program counter {pointer} at {cpu}")
        if index % 3 == 0:
            print(f"{cpu.ticks:9} clocks", *registers, flush=True)


if __name__ == "__main__":
    check_cycle()
