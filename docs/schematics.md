# Reading the 9100B control logic

The local drawings give different levels of detail. Page references below are
one-based PDF pages. State and ROM addresses are octal. Pin, flip-flop and
sense amplifier numbers follow the drawings.

| Source | What to look for |
| --- | --- |
| [HP factory schematics](../ref/9100B_FactorySchematics_12pages_Jun69.pdf) | p. 1 interconnects, pp. 2–3 diode gates, p. 5 qualifier matrix, p. 6 clock and complete drive-line matrix |
| [Tony Duell schematics](../ref/9100B-SchematicsByTonyDuell-187pages.pdf) | pp. 120–127 ROM addressing, pp. 128–136 sideboards and instruction decoders, pp. 146–149 program sequencer, pp. 150–152 qualifier terms, pp. 153–170 register inputs |
| [HP flowcharts D-09100-90370](../ref/9100B_Flowchart_09100-90370_21pages_Aug69.pdf) | sheet 1 control states and ISCL table, sheets 2–18 main states, sheet 19 program steps, sheet 20 transfer vectors and constants |

## Two address registers

The control address is six flip-flops F65 through F60. The high and low groups
of three drive the two sets of eight switches on control board 1. One selected
wire threads a subset of 29 toroids. Their outputs control memory, gate groups
of PCB sense amplifiers, drive a few register operations, and feed back to
the address flip-flops. The factory diagram gives a 3.5714 MHz crystal and
an 840 ± 20 ns clock period (560 ns plus 280 ns). One emulator tick represents
one such period. The ROM and flip-flop clock pulses have different phases.

The PCB address is a separate nine-bit value. Board 2 holds the five primary
bits F04…F00 and the four secondary bits F13…F10. A box marked `31 17` is
therefore at `(0o31 << 4) | 0o17`. Assembly 7 contains board 11 with the
512 × 64 ROM, board 12 with the drivers, and boards 13 and 14 with the odd
and even sense amplifiers. The interconnections identify the functions of
the lines. The factory matrix on p. 6 covers the **control board only**.
The main states in the assembler files are a symbolic reconstruction of
the flowcharts. The scans provide no complete 512-word binary dump.

## Transcribing the control ROM

[rope.py](../hp9100b/rope.py) follows the row order in D-09100-66551, lower
left. Each key is a labelled column and each tuple contains every row marked
with a dot. There are 62 drawn wires and 264 dots. The printed addresses skip
05 and 15. Their contents remain unspecified.

To read the scan I rendered p. 6 at 6200 pixels wide and used the crop
from (1320, 2200) to (4050, 3120). I aligned the grid to the printed rules,
allowing for skew. At each cell center I took the maximum dark-pixel count
in an 11 × 11 window with horizontal and vertical offsets of −3, 0 and +3.
The threshold was 90 pixels below gray level 128. I checked the resulting
signals against the boxes and arrows on sheet 1.
[test_rope.py](../tests/test_rope.py) checks row totals and the feedback
for every drawn column.

Four apparent conflicts with the control flowchart are resolved by the
factory dots. In each case the result agrees with the drawn arrow.

| Address | Box | Change to the signal list printed on sheet 1 | Successor |
| --- | --- | --- | --- |
| 45 | E | include IC65 | 00 |
| 16 | N | include IC63 | 20 |
| 32 | N8 | include IC63 | 65 |
| 31 | N11 | use IC64 in place of IC65 | 02 |

## Control address feedback

An F signal denotes a set flip-flop. E denotes its complement. The JK rule
is `F' = J·E + ¬K·F`, with multiplication for AND and addition for OR.
Each IC6x toroid drives **both** inputs of F6x, so the default successor is
the current address XOR the six IC bits. For instance the start-up circuit
forces D3 (26), then the matrix alone selects D2 (66), D4 (52), Z (61)
and A (00). This describes the physical control sequence. The emulator
handles the undrawn start-up transfer separately.

Additional terms on the gating board affect that feedback. The following
equations use asserted signals, with the ROM sense outputs enabled only
when selected. See factory pp. 2–3, columns N and L, especially J62 on p. 2,
and IQAM on p. 5. YDNE abbreviates the decode of C = 1001 binary.

```text
H   = ISC4·LNRUN

J60 = IC60 + IIQM + H + ISC2·YDNE
K60 = IC60 + IQS1 + LRDS
J61 = IC61 + IIQN + H
K61 = IC61 + IQS2
J62 = IC62 + IQAM + H + ISAN·F65·E51
K62 = IC62 + IQS3 + ISC3·E65·YSST + IC06·F61
J63 = IC63 + H + IC06·E60 + LRDS
K63 = IC63
J64 = IC64 + ISTO
K64 = IC64 + ISC2·(YDNE + E25·E24)
J65 = IC65
K65 = IC65 + LRDS + ISC3·NSST
```

The extra inputs are easiest to verify at the branches. At A (00) a halt
request sends control to T (57). Otherwise A and the single-step state Y
(50) select `40 | (IQAM << 2) | (IIQN << 1) | IIQM` in octal notation.
In the table, a shaded edge on the upper chart inhibits the instruction
outputs on that branch. The address outputs still take effect.

| IQAM | IIQN | IIQM | State | Selected PCB outputs |
| --- | --- | --- | --- | --- |
| 0 | 0 | 0 | 40 B | default address and instructions |
| 0 | 0 | 1 | 41 B′ | default address and instructions |
| 0 | 1 | 0 | 42 C | default address only |
| 0 | 1 | 1 | 43 F | F′ at 03 selects default address, instructions and qualifiers, then F² at 01 |
| 1 | 0 | 0 | 44 D′ | alternate address and instructions |
| 1 | 0 | 1 | 45 E | alternate address only |
| 1 | 1 | 0 | 46 D | alternate address and instructions |
| 1 | 1 | 1 | 47 G | instructions first, then S at 07 selects alternate address and qualifiers |

The primary field is shared by the two ordinary branch targets. Its low
two bits can change via IP01 and IP00. A transition between different
groups of four primary addresses also needs the qualifier lines QS4…6
to toggle F02…F04. For an unconditional jump such as 00 14 to 26 13,
the F and F′ path makes these lines available. An enabled read or store
can insert core memory cycles. LRDS includes a store request (factory
p. 3, column H, position 76).

In a special call
the qualifier combination IQC5 and IQS7 guarantees a match. At S, IQS3…1
clear selected low control bits from the default successor 77, choosing
among the special programs. Other examples of the extra terms are the
carry decision at 63 (F51 set goes to 33, clear to 37), and IC06 at 24
(set goes to 14, clear to 04).

## Reading different fields of one PCB word

Matching the 13-1 and 13-2 pin names on factory p. 1 to Duell p. 129 gives
the odd sense lines. These numbers describe wiring and do not specify the
byte order of a dump.

| Sense amplifiers, decimal | Function in the same order |
| --- | --- |
| 1, 3, 5, 7 | default secondary address D13, D12, D11, D10 |
| 9, 11, 13, 15 | alternate secondary address A13, A12, A11, A10 |
| 17, 19 | primary address P01, P00 |
| 35, 37 | IIQM, IIQN |
| 39, 41, 43, 45, 47 | QC4, QC5, QC1, QC3, QC2 |
| 49, 51, 53, 55, 57, 59, 61, 63 | QS1 through QS8 |

The remaining seven odd lines are shared. The ISCL table at the bottom of
sheet 1 lists which flip-flops are **complemented**. IHIB inhibits B and
IHIPS inhibits the primary and secondary address registers. With B inhibited,
F65 distinguishes RIA (clear) from RTV (set).

| Sense amp | 33 | 25 | 27 | 31 | 29 | 21 | 23 |
| --- | --- | --- | --- | --- | --- | --- | --- |
| Constant line | IC06 | IC05 | IC04 | IC03 | IC02 | IC01 | IC00 |
| RIA, indirect address | F02 | F01 | F00 | F13 | F12 | F11 | F10 |
| RTV, transfer vector | F02 | F01 | F00 | F13 | F12 | F04 | F03 |
| RCB, constant to B | — | F25 | F24 | F23 | F22 | F21 | F20 |

At Z (61) the RTV row can complement any of seven address bits. The term
`ISC3·F64` also drives K11 and K10 (factory p. 2, column L), so all transfer
targets end in 0 or 4 in octal. A main state and a ROM program step may
occupy the same address because the control board enables different fields
for each use.

The even outputs pass through the right sideboard. Duell pp. 132–136
show the connector order and decoder transistors. For example D28, D30,
D32 and D38 supply K50, K51, J51 and J50 respectively (p. 169). The
effects of D34 and D36 depend on address bits (p. 170). An operation name
in a chart box denotes the decoded effect.

Factory p. 3 gives the following address-dependent gating. The inputs in
each row are active only with the indicated sense output. For instance
IQ5254 at 30 04 selects both J52 and K52, written C52 on sheet 16.

| Sense output | Flip-flop inputs and additional conditions |
| --- | --- |
| D34, IQ5254 | J52 if F12, K52 if E13, J54 if E12·F13 |
| D36, IQ5354 | J53 if E11, K53 if F10, K54 if F11·E10 |
| D62, IQ4243 | J42 if E11, K42 if F10, J43 if E13, K43 if F12 |

Some chart boxes omit effects implied by that decoding. At 00 15 the
chart shows C42 without K43. At 30 03, 32 00, 32 03 and 37 00 it omits
J43, and at 37 04 it omits J42. The most conspicuous mismatch is 27 12
(sheet 8, LL18), where the annotation says J52 but IQ5254 at secondary
12 selects J54. These are points to verify against hardware.

## Qualifiers

The chart diamonds select rows and columns in the matrix on factory p. 5.
The terms in the selected intersections are ORed into IQAM. Duell pp. 130
and 150–152 show the external terms and the individual diode gates.
[qualifiers.py](../hp9100b/qualifiers.py) implements the names used by
the charts.

| | QS1 | QS2 | QS3 | QS4 | QS5 | QS6 | QS7 | QS8 |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| QC1 | YBFZ | YDNE | F54 | F24 | F50 | F52 | — | YSKIC |
| QC2 | YBFU | YEZR | YSIN | YB2111 | YSQK | YSQC | — | YGNPS |
| QC3 | YBFN | YGZR | F43 | F25 | F51 | F53 | YSQN | YCOD |
| QC4 | E50 | YENE | YSPR | YSQB | YRAD | YRUN | E30 | YCHA |
| QC5 | YB2102 | YDZR | YSQH | YSQD | YB0022 | YSQL | special call | NDSP |

In a bit pattern such as YB2102 the digit 2 means either value. The B and
character comparators normally use the low four bits. YSPR checks all six
B bits for octal 51. YSQL has two products on factory p. 5 and flowchart
sheet 8, giving `YBFU·E24·(E10 + F25)`. YSQH uses `YSKD·E54`. The keyboard
plug lists YSKD and YKDN separately, so the emulator accepts a separate
YSKD input and otherwise assumes the same level as YKDN. The default
levels of NPSE and NDGO are high.

The error lamp has a separate latch on board 9. QC1 with QS7 sets it.
QC1 and QC4 with QS6 reset it during the YRUN + F52 test at 00 03.
See the right margin of factory p. 5 and Duell p. 131.
