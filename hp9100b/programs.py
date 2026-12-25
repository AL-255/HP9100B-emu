"""ROM program steps, HP drawing B-09100-90370-19 (August 1969).

Each entry is a key mnemonic, "RTN ppSS" for a transfer via another cell,
or a four-digit address as written. Both parts of ppSS are octal. These
are annotations of the constant field, not the whole ROM word at that
address. A blank on this sheet leaves the field unknown.

For example, sheet 14 B20 starts at 22:03. The secondary counter runs
03, 02, 01, 00, 11, 10 (decimal decrement). That gives UP 3 6 0 /, then
RTN 2217, whose vector points to 32:04. The primary stays fixed.
"""

# Sheet 4 lists 00..37. For 40..57 and 60..77, the low four bits
# select the dispatch column in rows 24 and 22 on sheets 6 and 12.
# LN10 is ROM-only. X<-() shares HYPER (sheet 4 G15). EXP enters
# an exponent, EX computes e^x. ABS is |Y| and STO is X->().
_KEY_ROWS = (
    "0 1 2 3 4 5 6 7",
    "8 9 e a b f c d",
    "CLR DEC RUP STO Y<>() DOWN EXP UP",
    "XY RDOWN CHS + - / * CLRX",
    "Y->() STOP FMT IFFLAG GOTO PRINT END CONT",
    "X=Y LN10 X<Y X>Y SETFLAG ABS PI PAUSE",
    "ACC+ RCL POLAR ACC- INT LN RECT HYPER",
    "SIN TAN ARC COS EX LOG SQRT SUBRTN",
)
CODES: dict[str, int] = {
    name: code for code, name in enumerate(" ".join(_KEY_ROWS).split())
}
# At SDXT the STEP PROGRAM key (51) enters SLRN before ordinary dispatch.
# Sequences in the PCB ROM bypass SDXT and use the same code for ln(10).
KEYBOARD = {("STEP" if key == "LN10" else key): code for key, code in CODES.items()}

# Columns 00..07 on the first line of each row, 10..17 on the second.
# Preserve the unlabelled 3501 in cell 37:00. The ACC- path on sheet 12
# uses it as RTN 3501, leading via 35:01 to state 37:04.
_ROWS = {
    0o20: (
        "RTN 2317", "+", "1", "*", "LN10", "ARC", "RTN 2205", "1",
        "UP", "UP", "DOWN", "/", "RUP", "1", "CHS", "RDOWN",
    ),
    0o21: (
        "RTN 2206", "*", "UP", "UP", "RTN 2207", "*", "UP", "DOWN",
        "/", "ARC", "ABS", "XY", "UP", "ARC", "XY", "UP",
    ),
    0o22: (
        "0", "6", "3", "UP", None, "2514", "3510", "3314",
        "RTN 2217", "/", "DOWN", "+", "UP", "PI", "UP", "3204",
    ),
    0o23: (
        "-", "DOWN", "*", "PI", "UP", "RTN 2316", "5", "DEC",
        "DOWN", "UP", "*", "PI", "*", "2", "3210", "2604",
    ),
    0o24: (
        "3714", "3414", "RTN 2401", "CHS", "UP", "LN", "SQRT", "DOWN",
        "/", "DOWN", "-", "RUP", "+", "1", "UP", "UP",
    ),
    0o25: (
        "1314", "RTN 2500", "DOWN", "+", "ABS", "RUP", "SQRT", "DOWN",
        "+", "1", "3510", "RTN 2512", "CHS", "*", "UP", "UP",
    ),
    0o26: (
        "+", "LN10", "+", "DOWN", "*", "RUP", "LN10", "ARC",
        "1014", "RTN 2617", "RUP", "UP", "/", "RUP", "EXP", "3514",
    ),
    0o27: (
        "RTN 2610", "RUP", "1", "RDOWN", "SQRT", "DOWN", "+", "1",
        "*", "UP", "UP", "DOWN", "/", "RUP", "DOWN", "RDOWN",
    ),
    0o30: (
        "2", "+", "CHS", "2100", "RTN 3003", "ARC", "XY", "RTN 3017",
        "DOWN", "/", "DOWN", "+", "RUP", "-", "3700", "2714",
    ),
    0o31: (
        "RTN 3016", "XY", "DOWN", "f", "Y->()", "+", "f", "e",
        "Y<>()", "+", "e", "Y<>()", "UP", "ARC", "XY", "UP",
    ),
    0o32: (
        "CHS", "3500", "RTN 3201", "+", "DOWN", "*", "PI", "UP",
        "5", "DEC", "2600", "RTN 3017", "f", "XY", "e", "d",
    ),
    0o33: (
        "RTN 3017", "XY", "RTN 3201", "DOWN", "/", "PI", "*", "0",
        "8", "1", "RTN 3212", "-", "RTN 3017", "CHS", "DOWN", "UP",
    ),
    0o34: (
        None, "RCL", "SETFLAG", "UP", "XY", "f", "STO", "e",
        "STO", "CLRX", "RTN 3600", "/", "LN10", "RDOWN", "1", "RDOWN",
    ),
    0o35: (
        "2114", "3704", "RTN 3511", "XY", "DOWN", "*", "ARC", "*",
        "XY", "2714", "RTN 3601", "RUP", "UP", "*", "DOWN", "/",
    ),
    0o36: (
        "1414", "3310", "RTN 3500", "DOWN", "/", "RUP", "UP", "RUP",
        "SQRT", "DOWN", "-", "RUP", "1", "UP", "*", "UP",
    ),
    0o37: (
        "3501", "XY", "CHS", "UP", "RTN 3500", "XY", "DOWN", "ABS",
        "*", "RUP", "SQRT", "DOWN", "+", "EXP", "ARC", "XY",
    ),
}
PROGRAMS: dict[int, str] = {
    (primary << 4) | secondary: step
    for primary, row in _ROWS.items()
    for secondary, step in enumerate(row)
    if step is not None
}
