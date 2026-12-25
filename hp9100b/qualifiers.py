"""Qualifier inputs to IQAM on boards 09100-66556 and 09100-66509.

Names follow the diamonds in the HP flowcharts. F denotes a set flip-flop
and E its complement. Tests sample the state before the clock edge.
"""

import re


_PINS = {
    "YRUN", "YRAD", "YFXD", "YKDN", "YCHA", "YCOD", "YGNPS", "YSKIC",
    "YCPS", "NDSP", "NDGO", "NPSE", "YSST", "YSSR", "YSSS",
}


def _term(cpu, name: str) -> bool:
    pin = cpu.pins.get
    if name in _PINS:
        return pin(name, name in {"NPSE", "NDGO"})

    bit = re.fullmatch(r"Y?([FE])([0-57])([0-5])", name)
    if bit:
        polarity, group, index = bit.groups()
        # Each entry gives the value followed by the number of flip-flops.
        value, width = {
            "0": (cpu.pc >> 4, 5), "1": (cpu.pc, 4), "2": (cpu.b, 6),
            "3": (cpu.c, 5), "4": (cpu.w, 6), "5": (cpu.f, 5), "7": (cpu.e, 4),
        }[group]
        if int(index) < width:
            return bool(value & (1 << int(index))) == (polarity == "F")

    # The BFF and CFF comparators ignore the high control bits.
    b, c = cpu.b & 15, cpu.c & 15
    match name:
        case "YBFZ" | "BFZ":
            return b == 0
        case "YBFU" | "BFU":
            return b == 1
        case "YBFN" | "BFN":
            return b == 9
        # 2 in a pattern on the drawings means either binary value.
        case "YB2111":
            return b & 0b0111 == 0b0111
        case "YB2102":
            return b & 0b0110 == 0b0100
        case "YB0022":
            return b & 0b1100 == 0
        case "YB1000":
            return b == 8
        case "YDZR":
            return c == 0
        case "YDNE":
            return c == 9
        case "YSIN":
            return c in (10, 13)  # Ds, Es
        case "YEZR":
            return c == 11
        case "YENE":
            return c == 12
        case "YGZR":
            return c == 14
        case "YMSD":
            return c in (9, 12)
        case "YLSD":
            return c in (11, 14)
        case "YSPR":
            return cpu.b == 0o51  # key code in SLRN, sheet 3
        case "YSQB":
            return pin("YFXD", False) and bool(cpu.f & 1)
        case "YSQC":
            return cpu.b & 0b010011 == 0b010010  # F24 F21 E20
        case "YSQD":
            return pin("YFXD", False) and b == 0
        case "YSKD":
            return pin("YSKD", pin("YKDN", False))
        case "YSQH":
            return _term(cpu, "YSKD") and not cpu.f & 0o20
        case "YSQK":
            return pin("YCPS", False) and pin("NDGO", True) and bool(cpu.w & 1)
        case "YSQL":
            # Sheet 8 spells out both products. Sheet 2 uses only the first.
            return cpu.b & 0o37 == 1 and (not cpu.pc & 1 or bool(cpu.b & 0o40))
        case "YSQN":
            return (pin("NPSE", True) and bool(cpu.pc & 8)) or b <= 8
    raise ValueError(f"unknown qualifier {name!r}")


def met(cpu, name: str) -> bool:
    """OR the selected qualifiers, e.g. 'YBFU+YBFZ' or 'F51 + F53'."""
    # Evaluate all terms so a true input cannot hide a transcription error.
    return any([_term(cpu, term.strip()) for term in name.split("+")])
