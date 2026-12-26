"""HP 9100B six-bit magnetic core storage.

Address wiring follows the June 1969 factory schematics, sheets 1 and 12.
The array is indexed by selected core cell, so aliases share storage. No
current timing or power-up contents are inferred from the drawings.
"""

from collections.abc import Iterable


# Flatten the Gray-code layout on sheet 12 in ascending F43..F40 order.
# F44 selects the user registers. Only they use F45 as a page selector.
_INTERNAL = (
    "X", "Z",  "Y",  "T",
    "X", "P",  "Y",  "T",
    "X", "Zc", "Yc", "T",
    "X", "A",  "Yc", "T",
)
_ROWS = tuple(dict.fromkeys(_INTERNAL))
_INTERNAL_ROW = tuple(_ROWS.index(name) for name in _INTERNAL)

# Choose the smallest address when several select the same word.
WORDS = {name: _INTERNAL.index(name) for name in _ROWS}
WORDS.update({
    page + label: base + i
    for page, base in (("+", 0o20), ("-", 0o60))
    for i, label in enumerate("0123456789eabfcd")
})

# Core address selectors for program positions 0..9, a..d in step order.
# Ds (12 octal) and Es (15 octal) share the D9 and E1 wires respectively.
CHARACTERS = (*range(10), 0o13, 0o14, 0o16, 0o17)
_CHAR_ROW = (*range(10), 9, 10, 11, 11, 12, 13)


def _check(value: int, bits: int, field: str) -> None:
    if not isinstance(value, int) or not 0 <= value < 1 << bits:
        raise ValueError(f"{field} must be an unsigned {bits}-bit integer")


def _index(word: int, char: int, f52: int) -> int:
    _check(word, 6, "word")
    _check(char, 5, "char")
    _check(f52, 1, "F52")
    if word & 0o20:
        row = 8 + (word & 0o17) + ((word & 0o40) >> 1)
    else:
        row = _INTERNAL_ROW[word & 0o17]
    # F34 overrides the low four character bits to select IA1 or IA2.
    column = 14 + f52 if char & 0o20 else _CHAR_ROW[char]
    return row * 16 + column


# Each register occupies 14 consecutive cells followed by IA1 and IA2.
_START = {name: _index(word, 0, 0) for name, word in WORDS.items()}
_SNAPSHOT_WORDS = ("X", "Y", "Z", "T", "A", "P", "Yc", "Zc") + tuple(
    f"{page}{i:x}" for page in "+-" for i in range(16)
)
_SNAPSHOT_ROWS = tuple(slice(_START[name], _START[name] + 16) for name in _SNAPSHOT_WORDS)


class CoreMemory:
    """Forty words of 14 data or program cells and two instant-access cells.

    Supply word = F45..F40, char = F34..F30 and value = F25..F20, with
    the lowest-numbered flip-flop in each group at bit zero.
    """

    def __init__(self) -> None:
        self._cells = bytearray(40 * 16)

    def read(self, word: int, char: int, f52: int = 0) -> int:
        """Inspect a cell without issuing a read pulse."""
        return self._cells[_index(word, char, f52)]

    def destructive_read(self, word: int, char: int, f52: int = 0) -> int:
        """Issue IRDM. The caller handles sensing and the later IWTM pulse."""
        index = _index(word, char, f52)
        value = self._cells[index]
        self._cells[index] = 0
        return value

    def write(self, word: int, char: int, value: int, f52: int = 0) -> None:
        _check(value, 6, "value")
        self._cells[_index(word, char, f52)] = value

    def read_register(self, name: str) -> tuple[int, ...]:
        """Return D0..D9, E0, E1, G0, G1, including all sign and blank bits."""
        start = _START[name]
        return tuple(self._cells[start:start + 14])

    def snapshot(self) -> bytes:
        """Copy X, Y, Z, T, A, P, Yc, Zc, +0…+f and -0…-f in that order.

        Each row includes all 14 register cells followed by IA1 and IA2.
        A destructive read leaves its cell clear until the write-back pulse.
        """
        return b"".join(self._cells[row] for row in _SNAPSHOT_ROWS)

    def write_register(self, name: str, values: Iterable[int]) -> None:
        """Load the 14 program positions, leaving both IA cells intact."""
        start = _START[name]
        values = tuple(values)
        if len(values) != 14:
            raise ValueError("expected 14 characters")
        for value in values:
            _check(value, 6, "value")
        self._cells[start:start + 14] = bytes(values)

    def display(self, name: str) -> str:
        """Inspect a register in floating notation, without rounding or CRT timing."""
        return self.format_register(self.read_register(name))

    @staticmethod
    def format_register(raw: tuple[int, ...]) -> str:
        """Format a snapshot of the 14 cells returned by read_register.

        Use F24 at D9 and E1 for the signs, F25 for blanking, and the
        nondecimal glyphs from display flowchart 09100-90370 sheet 2.
        """
        def glyph(value: int) -> str:
            return " " if value & 0o40 else "0123456789-ab.cd"[value & 0o17]

        sign = "-" if raw[9] & 0o20 else "+"
        esign = "-" if raw[11] & 0o20 else "+"
        digits = "".join(map(glyph, raw[9::-1]))
        mantissa = (digits[0] + "." + digits[1:]).rstrip()
        return f"{sign}{mantissa}  {esign}{glyph(raw[11])}{glyph(raw[10])}"
