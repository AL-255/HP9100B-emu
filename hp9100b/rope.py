"""HP 9100B control board drive lines (D-09100-66551, factory PDF p. 6).

One tuple per printed column, in toroid order. Comments refer to the boxes
on flowchart sheet 1. The drawing skips 05 and 15 octal. See docs/schematics.md
for discrepancies between the drawings and for the external JK inputs.
"""

LINES = (
    "ISRS", "IRCY", "ITMS", "ITBS", "IIBF", "ISC3", "ISC1", "ISC2", "ITBA", "ISC4",
    "ITSB", "IRDM", "ISDL", "ISAL", "ISPL", "ISCL", "IHIPS", "IHIB", "ISQL", "ISIL",
    "IDBF", "IC60", "IC61", "IC62", "ISAN", "IC63", "IC64", "IWTM", "IC65",
)

ROPE = {
    0o00: ("IRCY", "ISC4", "IHIPS", "ISQL", "IC65"),  # A
    0o01: ("IC60",),  # F²
    0o02: ("IRDM", "IC62", "ISAN", "IC63", "IC65"),  # N2
    0o03: ("IRCY", "ISDL", "ISPL", "ISQL", "ISIL", "IC61"),  # F'
    0o04: ("ITMS", "IC60", "IC62", "IC64", "IC65"),  # N6
    0o06: ("IRDM", "IC60", "IC61", "IC62", "ISAN", "IC63"),  # N13
    0o07: ("IRCY", "ISAL", "ISPL", "ISQL", "IC63", "IC64", "IC65"),  # S
    0o10: ("IRDM", "ISAN", "IC63", "IC64", "IC65"),  # K
    0o11: ("IC64", "IWTM"),  # N10
    0o12: ("ITBS", "IC61", "IC62", "IC64"),  # C6
    0o13: ("IC65",),  # V
    0o14: ("ITBA", "IC60", "IC62", "IC63", "IC64", "IC65"),  # N7
    0o16: ("IRDM", "IC61", "IC62", "ISAN", "IC63", "IC64"),  # N
    0o17: ("ISC3",),  # U
    0o20: ("IC60", "IC61", "IC62", "IC64", "IWTM"),  # R
    0o21: ("IC60", "IC62", "IWTM"),  # N4
    0o22: ("IC61", "IC62", "IWTM", "IC65"),  # C3
    0o23: ("ITMS", "IC61", "IWTM", "IC65"),  # A4
    0o24: ("IRCY", "ISCL", "IHIPS", "IC64"),  # N5
    0o25: ("IC60", "IC63"),  # C9
    0o26: ("IC65",),  # D3
    0o27: ("IIBF", "IC63"),  # A3
    0o30: ("IRDM", "IC63", "IC65"),  # L
    0o31: ("ISC1", "IC60", "IC61", "IC63", "IC64"),  # N11
    0o32: ("ISC4", "IRDM", "IC60", "IC61", "IC62", "ISAN", "IC63", "IC65"),  # N8
    0o33: ("IIBF", "IC62"),  # A6
    0o34: ("IRCY", "ISCL", "IHIPS", "IC65"),  # C8
    0o35: ("IRCY", "ISCL", "IHIB", "IC63"),  # C1
    0o36: ("IRDM", "IC61", "IC62", "IC63"),  # P
    0o37: ("IRCY", "ISCL", "IHIB", "IC63"),  # A5
    0o40: ("IRCY", "ISDL", "ISPL", "ISIL", "IC65"),  # B
    0o41: ("IRCY", "ISDL", "ISPL", "ISIL", "IC60", "IC65"),  # B'
    0o42: ("IRCY", "ISDL", "ISPL", "IC61", "IC65"),  # C
    0o43: ("IC65",),  # F
    0o44: ("IRCY", "ISAL", "ISPL", "ISIL", "IC62", "IC65"),  # D'
    0o45: ("IRCY", "ISAL", "ISPL", "IC60", "IC62", "IC65"),  # E
    0o46: ("IRCY", "ISAL", "ISPL", "ISIL", "IC61", "IC62", "IC65"),  # D
    0o47: ("IRCY", "ISIL", "IC65"),  # G
    0o50: ("IRCY", "IHIPS", "ISQL", "IC63"),  # Y
    0o51: ("ISC4", "IRDM", "IC61", "IC62", "IC63", "IC64"),  # S2
    0o52: ("ITMS", "IC60", "IC61", "IC63", "IC64"),  # D4
    0o53: ("ISRS", "IC60", "IC61"),  # W
    0o54: ("ITSB", "IC61", "IC62", "IC63", "IC64"),  # C4
    0o55: ("ITMS", "IC62", "IC63", "IC64"),  # C7
    0o56: ("ITBA", "IDBF", "IC60", "IC61", "IC62", "IC63", "IC64", "IC65"),  # N3
    0o57: ("ISC3",),  # T
    0o60: ("IC64", "IWTM", "IC65"),  # M
    0o61: ("IRCY", "ISC3", "ISCL", "IHIB", "IC60", "IC64", "IC65"),  # Z
    0o62: ("IDBF", "IC63", "IC64", "IC65"),  # C5
    0o63: ("IRDM", "ISAN", "IC63", "IC65"),  # A2
    0o64: ("ISC2", "IC63"),  # C10
    0o65: ("ITSB", "IC62", "IC63", "IC64", "IC65"),  # N9
    0o66: ("IRCY", "ISAL", "ISCL", "IHIPS", "IC62", "IC63", "IC64"),  # D2
    0o67: ("IC60", "IC61", "IC62", "IC64", "IWTM", "IC65"),  # S3
    0o70: ("ITBA", "IC61", "IC62", "IC63", "IC65"),  # D1
    0o71: ("ITBA", "IC63"),  # T1
    0o72: ("IC60", "IC61", "IC64"),  # S1
    0o73: ("ITBS", "ITSB", "IC63"),  # A1
    0o74: ("IRDM", "IC61", "IC62", "IC63", "IC65"),  # C2
    0o75: ("ISC1", "IC60", "IC61", "IC63", "IC64", "IC65"),  # N12
    0o76: ("ITBA", "IC60", "IC61", "IC65"),  # C0
    0o77: ("ISC1", "IC60", "IC62", "IC65"),  # N1
}


def toggle_mask(address: int) -> int:
    """Return IC65..IC60 as a mask, before the additional JK inputs."""
    return sum(1 << bit for bit in range(6) if f"IC6{bit}" in ROPE[address])
