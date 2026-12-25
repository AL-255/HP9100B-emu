// HP 9100B as seen by the operator. Each bank runs from the CRT to the
// front edge. Keys within a row are [physical ID, printed legend, plastic].
// Reference: https://www.hpmemoryproject.org/pict/timeline/dave_cochran/hp9100b_hr.jpg
//
// IDs follow hp9100b.programs.CODES with two additional physical controls.
// X<-() shares a program code with HYPER, and STEP advances the program.
// LN10 is internal to the ROM and has no key.
export const banks = [
  [
    [['POLAR', 'TO\nPOLAR', 'tan'], ['ABS', '|y|', 'tan'], ['ARC', 'arc\n▼', 'tan']],
    [['RECT', 'TO\nRECT', 'tan'], ['INT', 'int x', 'tan'], ['HYPER', 'hyper\n▼', 'tan']],
    [['RCL', 'RCL', 'tan'], ['EX', 'eˣ', 'tan'], ['SIN', 'sin x', 'tan']],
    [['ACC-', 'ACC\n−', 'tan'], ['LN', 'ln x', 'tan'], ['COS', 'cos x', 'tan']],
    [['ACC+', 'ACC\n+', 'tan'], ['LOG', 'log x', 'tan'], ['TAN', 'tan x', 'tan']],
  ],
  [
    [['a', 'a', 'ivory'], ['b', 'b', 'ivory'], ['XY', 'x⇄y', 'dark']],
    [['c', 'c', 'ivory'], ['d', 'd', 'ivory'], ['RDOWN', 'ROLL\n↓', 'dark']],
    [['e', 'e', 'ivory'], ['f', 'f', 'ivory'], ['RUP', '↑\nROLL', 'dark']],
    [['Y->()', 'y→( )', 'dark'], ['Y<>()', 'y⇄( )', 'dark'], ['DOWN', '↓', 'dark']],
    [['STO', 'x→( )', 'dark'], ['X<-()', 'x←( )', 'dark'], ['UP', '↑', 'dark']],
  ],
  [
    [['SQRT', '√x', 'dark'], ['CHS', 'CHG\nSIGN', 'ivory'], ['EXP', 'ENTER\nEXP', 'ivory'], ['CLRX', 'CLEAR\nx', 'ivory']],
    [['/', '÷', 'dark'], ['7', '7', 'ivory'], ['8', '8', 'ivory'], ['9', '9', 'ivory']],
    [['*', '×', 'dark'], ['4', '4', 'ivory'], ['5', '5', 'ivory'], ['6', '6', 'ivory']],
    [['-', '−', 'dark'], ['1', '1', 'ivory'], ['2', '2', 'ivory'], ['3', '3', 'ivory']],
    [['+', '+', 'dark'], ['0', '0', 'ivory'], ['DEC', '•', 'ivory'], ['PI', 'π', 'ivory']],
  ],
  [
    [['CLR', 'CLEAR', 'tan'], ['IFFLAG', 'IF\nFLAG', 'tan'], ['SETFLAG', 'SET\nFLAG', 'tan']],
    [['FMT', 'FMT', 'tan'], ['X<Y', 'IF\nx<y', 'tan'], ['PAUSE', 'PAUSE', 'tan']],
    [['PRINT', 'PRINT\nSPACE', 'tan'], ['X=Y', 'IF\nx=y', 'tan'], ['STOP', 'STOP', 'tan']],
    [['SUBRTN', '▲SUB▼\nRETURN', 'tan'], ['X>Y', 'IF\nx>y', 'tan'], ['END', 'END', 'tan']],
    [['CONT', 'CONT', 'tan'], ['GOTO', 'GO TO\n( )( )', 'tan'], ['STEP', 'STEP\nPRGM', 'tan']],
  ],
]
