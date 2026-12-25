"""One pulse on the low four buffer flip-flops F23..F20.

Reduced from the J/K inputs in columns E, C, A of factory sheet 2 and
the YB terms in columns H and J of sheets 2 and 3. Sign, blanking, and
carry belong to other flip-flops. All sixteen input codes are meaningful.
"""


def _check_digit(n: int) -> None:
    if not isinstance(n, int) or not 0 <= n < 16:
        raise ValueError("expected a four-bit buffer digit")


def increment(n: int) -> int:
    """IIBF. YBFN detects exactly 9. Other inputs count up in binary."""
    _check_digit(n)
    return 0 if n == 9 else (n + 1) & 0xF


def decrement(n: int) -> int:
    """IDBF. YBFZ sets bit 3 on underflow, leaving bits 1 and 2 clear."""
    _check_digit(n)
    return 9 if n == 0 else n - 1


def complement(n: int) -> int:
    """ICBF. Nine's complement on BCD inputs, with JK behavior for 10..15."""
    _check_digit(n)
    # F20 toggles, F21 holds, F22 toggles if F21, and F23' = E23 E22 E21.
    low = (n ^ 1 ^ ((n & 2) << 1)) & 7
    return low | (8 if n < 2 else 0)


# Flowchart sheets 2 and 20. Each entry is the BFF at 03-00, F25 first.
# F25 shifts the numeral 1 left. The blank uses separate ROM locations
# 02-17 (right) and 03-17 (left). Both sheets leave 00-15 unspecified.
_RIGHT = (
    0o20, 0o60, 0o30, 0o20, 0o20, 0o22, 0o22, 0o20,
    0o20, 0o20, 0o32, 0o20, 0o22, None, 0o32, 0o20,
)
_LEFT = (
    0o04, 0o37, 0o02, 0o12, 0o31, 0o10, 0o00, 0o36,
    0o00, 0o10, 0o33, 0o02, 0o01, 0o17, 0o03, 0o03,
)
SEGMENT_BLANK = (0o32, 0o37)


def segments(char: int, left: bool) -> int:
    """Return the six-bit character decode word for the requested half."""
    _check_digit(char)
    value = (_LEFT if left else _RIGHT)[char]
    if value is None:
        raise KeyError("no right-half decimal point in flowchart 00-15")
    return value
