# Reading the reconstructed firmware

The local reference set used here includes HP's June 1969 factory schematics,
D-09100-90370 flowcharts dated August 1969, Tony Duell's circuit drawings,
and HP service manual 09100-90034 dated January 1971. The drawing numbers,
sheet numbers and box names below are intended to make each interpretation
checkable without relying on the behavior of a PC calculator.

## One control clock

[Machine.tick](../hp9100b/machine.py) starts with the selected wire's
[29 possible outputs](../hp9100b/rope.py). The IC toroids specify the bits
of the next control address to complement. The program then accounts for
the extra inputs to the address flip-flops, including the qualifier match,
inhibit, store request and carry. The [wiring notes](schematics.md) give
their equations.

At control address 00 the main qualifier samples the old flip-flops. On an
enabled instruction clock, [datapath.apply](../hp9100b/datapath.py) computes
the new values from that same set of old outputs. Reads and writes take
additional control clocks. For example, a read through K and M has the
following sequence.

| Clock | Effect |
| --- | --- |
| Main instruction | Select the core address. IRDR presets the low buffer bits. J24 and J25 can preset the other two bits. |
| 10 (K) | IRDM clears the selected cell. ISAN masks the six buffer bits with the sensed data. |
| 60 (M) | IWTM writes the buffer back and releases the special address selects. |

This matters even on a display pass. A sign bit left clear before K can
erase a sign in core. `CoreMemory.read` and `read_register` are passive
debugger operations, so one can inspect the cleared cell between K and M.

## Main ROM source

Each non-comment line in the `.asm` files describes one decoded word.

```text
1201 F51 *1204 1204 ITSB K24 K25 K40 J41 J34 ISTO
```

At 12-01, test F51. The next two fields are the destinations on zero and
one. Here the destination is 12-04 for either outcome. The star suppresses
the instruction group when F51 is clear. When set, the machine executes
the transfers and store in parallel. A dash in the qualifier column denotes
an unconditional transition. The loader selects the extended F path for
jumps that change the upper three primary bits. ITBS substitutes the old
buffer nibble for the secondary address.

The control board can use different fields of the same PCB location.
A qualifier prefixed with `@` selects a special sequence. The destinations
on that line annotate an entry or base address and an expected continuation.
Actual execution uses the selected address lines, register contents and
transfer vectors. The continuation can vary with the caller.

| Call | Control entry | Operation |
| --- | --- | --- |
| `@DISPLAY` | 70 | Decode the two halves of a displayed character |
| `@TV` | 71 | Transfer through the vector selected by B |
| `@SIGN` | 72 | S2 conditionally complements F24, S3 writes back |
| `@ADD` | 73 | Count the addend down while pulsing the decimal incrementer |
| `@CONT` | 75 | Resume a sequence using the director already in T |
| `@CONST` | 76 | Fetch a constant through RIA and expand repeated digits |
| `@STEP` | 77 | Initialize a sequence of ROM keystrokes |

For example, the degrees path for SIN enters 21-03 on sheet 14. The first
program step at 22-03 is UP. States N1 through N13 use T IA2 as the director
and T IA1 as the remaining step address. The secondary count follows
03, 02, 01, 00, 11, 10 because decimal decrement wraps zero to nine.
The steps are UP, 3, 6, 0, divide, and a transfer through 22-17 to 32-04.
This forms a fraction of a circle. The later rotations use the same core,
adder and constant loader that ordinary keyboard operations use.

## Evidence and open questions

The factory control matrix gives 62 populated columns. The two absent
addresses, 05 and 15, remain unspecified. The symbolic PCB fields were
reconstructed from the flowcharts. They give resolved destinations and
decoded transfers. Unused sense bits, the precise contents of some shared
fields and electrical timing remain unknown.

Key discrepancies and inferences are recorded here and beside the affected
instructions. The raw printed transfer entries remain available in
`rom.PRINTED_VECTORS`.

| Location | Interpretation used by the emulator |
| --- | --- |
| 04-03 | Sheet 20 says 17-00. Sheet 9 returns P7 to S7 at 12-00, checking for a final carry and setting the normalization return. |
| 04-11 | Sheet 20 says 13-04. The return from T11 on sheet 11 goes to T7 at 12-04. |
| 07-02 | Sheet 20 leaves the entry blank. D4 uses this vector to reach SDSP at 03-00 on sheet 2. |
| 02-17, 03-04, 03-06 | Faded display logic and sign preservation require interpretation. The display source marks the inferred instructions. |
| 07-16, 15-12 | Follow the F50 entry condition of SDIV and clear F51 for its divide-by-zero test. For the square-root trial digit, decrement C at P13 despite the printed IDEF. |
| 12-02, 13-16 | The sign change and final write are handled by S2 and S3, avoiding a second toggle. |
| 14-13, 27-12 | Comparison reuses its prepared director. Decode IQ52,54 as J54 at secondary 12, preserving the running program director across word boundaries. |
| 27-04, 37-00 | Omit a duplicate decrement that skipped D8 on recall. Include the J43 gate selecting the working stack during accumulation. |
| 33-11 | Infer a shared store through 33-00. IDBF selects 30-10 for SIN before that store. |
| 35-07 | Infer J34 to clear the offset in Yc IA2 on the logarithm domain-error path. |
| Sheet 20 constants | The digits and repeat counts are transcribed. Some indirect addresses were inferred by matching decimal rotation values. Several streams of nines are indistinguishable. |

Some read boxes omit one or both of J24 and J25. Where a read must preserve
the original sign or blank bits we explicitly preset the appropriate lines.
Examples include 14-17 for comparing signed exponents, 22-17 for a subroutine
on the current page, and 32-04 for angles smaller than one revolution.
Other reads intentionally mask bits, such as 06-10. These choices need a
PCB readout or a probe trace for independent verification.

## External signals and verification

`Machine.press` allows a released-key display pass, holds the key through
the sampling state, releases it and waits for the next poll. PROGRAM mode
holds it through the second sample at LL12. YRUN selects the front panel
mode. LNRUN independently requests a control halt. YCHA, YCOD and YGNPS
default to ready. YCPS defaults low. In the long diagnostic the test
pulses YCPS at 01-10 to let SDIR count down PAUSE. The host supplies these
events without modeling switch bounce, the CRT beam or line frequency.
Printer, card and other peripheral strobes have no attached devices.

[Service tests](../tests/test_service_manual.py) start at the keyboard.
The [long diagnostic](../tests/diagnostic.py) uses the Code columns of
09100-76501 in Appendix B, PDF pages 82–85. It loads the two pages of
14 program words each into core, bypassing card transport. Each word holds
14 six-bit cells, giving 392 step positions. User registers e and f on
each page are outside that sequence. A successful loop reaches the three
PAUSE instructions at −b6 through −b8 for each digit. The test checks the
stored display values and the program counter through the first wrap.
Passing this test constrains the reconstruction, but cannot identify every
bit of the physical ROM.
