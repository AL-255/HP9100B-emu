"""Symbolic reconstruction of the 512 PCB words, D-09100-90370.

The program, constant and microinstruction fields at an address coexist.
A four-digit address on a sheet is a pair of octal fields, not one number.
"""

from dataclasses import dataclass
from pathlib import Path


def addr(pair: str) -> int:
    if len(pair) != 4 or pair[0] not in "0123" or pair[2] not in "01":
        raise ValueError(f"invalid primary/secondary address {pair!r}")
    return (int(pair[:2], 8) << 4) | int(pair[2:], 8)


def label(pc: int) -> str:
    return f"{pc >> 4:02o}{pc & 15:02o}"


@dataclass(frozen=True)
class Word:
    test: str
    zero: int
    one: int
    inhibit: int
    signals: tuple[str, ...]


def load() -> dict[int, Word]:
    rom = {}
    for path in sorted(Path(__file__).parent.glob("*.asm")):
        for n, line in enumerate(path.read_text().splitlines(), 1):
            fields = line.partition("#")[0].split()
            if not fields:
                continue
            name, test, zero, one, *signals = fields
            pc = addr(name)
            if pc in rom:
                raise ValueError(f"{path.name}:{n}: duplicate {name}")
            # IIQN (2) inhibits on a miss, IIQM (1) on a match.
            mask = 2 * zero.startswith("*") + one.startswith("*")
            if test == "-" and (pc ^ addr(zero.lstrip("*"))) & ~63:
                mask = 3  # F, F', F² use ISQL for upper primary bits.
            if test.startswith("@"):
                mask = 3
            rom[pc] = Word(test, addr(zero.lstrip("*")), addr(one.lstrip("*")),
                           mask, tuple(signals))
    return rom


# Sheet 20, transfer vectors. A dash means the drawing gives no value.
_VECTOR_ROWS = (
    "1410 3010 ---- 1700 0614 3610 3200 1300 1104 1304 1010 3000 1500 3014 3204 3110",
    "3604 ---- ---- 1214 ---- 1004 3304 ---- 1210 3114 ---- 3104 1310 1514 ---- 0614",
    "3710 ---- ---- ---- 3400 3504 3100 ---- 1304 3214 ---- ---- 3404 ---- 0714 2710",
    "0014 1400 ---- 1110 ---- ---- ---- ---- 3500 ---- ---- ---- 3410 ---- ---- 2010",
)
VECTORS = {
    primary << 4 | secondary: addr(target)
    for primary, row in enumerate(_VECTOR_ROWS, 4)
    for secondary, target in enumerate(row.split()) if target != "----"
}


# Preserve the printed cells. Follow the labeled returns on sheets 9
# (P7 -> S7) and 11 (T11 -> T7). D4 returns to SDSP on sheet 2.
PRINTED_VECTORS = VECTORS.copy()
VECTORS.update({addr("0403"): addr("1200"), addr("0411"): addr("1204"),
                addr("0702"): addr("0300")})

# Sheet 20 constants. Parentheses give runs, consumed by C10. An open
# run of nines extends to D9. There is no binary ROM dump in the repo.
_CONSTANT_ROWS = {
    0o02: "3 1 4 1 5 9 2 6 5 3 6 0 02 02 - -",
    0o10: "9* 62 9* 62 62 8 63 9* 62 8 6 5 2 4 9 12",
    0o11: "9* 5 03 03 9* 9* 7 8 5 3 9 8 1 6 32 92",
    0o12: "9* 9* 9* 9* 6 9 3 1 4 7 1 8 0 5 6 0",
    0o13: "9* 5 02 32 3 03 9 5 3 1 0 1 7 9 8 03",
    0o14: "9* 9* 9* 9* 5 0 03 03 9* 5 0 32 0 8 5 53",
    0o15: "9* 2 3 0 2 5 8 5 0 9 2 9 9 02 02 -",
    0o16: "- - - - - - - - - - 9* 9* 62 62 - -",
    0o17: "- - - - - - - - - - 9* 9* 63 63 - -",
}
CONSTANTS = {
    p << 4 | s: (int(token[0]), {"": 1, "2": 2, "3": 3, "*": 16}[token[1:]])
    for p, row in _CONSTANT_ROWS.items()
    for s, token in enumerate(row.split()) if token != "-"
}

# The chart names each pointer but gives no complete table of RIA bits.
# At 24-16 and 24-11, start with the last printed digit of pi or ln(10).
INDIRECT = {addr("0216"): addr("0215"), addr("1517"): addr("1516")}

# At 30-05 (sheet 16), G0, G1, D0, ... D9 index decimal rotations
# i = 0..11. Infer each destination from the printed digit streams for
# 10**i * atan(10**-i) and, on the primed row, 10**i * ln(1 + 10**-i).
# Several pencilled labels conflict with the digits. For example 15-12
# marked D5 would fetch part of ln(10). Addresses of identical runs of
# nines are uncertain. D'4 and D'5 use the same closest printed stream.
# These symbolic stream selections still need verification against a PCB.
for p, row in [
    (0o16, "1117 1017 1006 1715 1615 1003 1002 1500 1612 1100 1400 1300"),
    (0o17, "1217 1317 1417 1305 1407 1103 1406 1406 1102 1302 1405 1301"),
]:
    for s, target in zip((0o16, 0o17, *range(10)), row.split(), strict=True):
        INDIRECT[p << 4 | s] = addr(target)
