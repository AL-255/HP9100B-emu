# What the supplied simulator can verify

The bundled Windows simulator is useful for checking **user program codes**
and ordinary key sequences. Its arithmetic paths run on the PC. A match
on a displayed answer gives little evidence about HP control states,
timing, intermediate digits or even the last digits of a calculation.

The author's own notes in `ref/HP9100B/HP9100BHelp.pdf` (PDF page 6) report
that the supplied diagnostic can fail on trigonometric and inverse
trigonometric operations because of differences in guard digits. They
also give a useful discriminator for testing decimal hardware. The HP
reportedly gives 5 for `9 + b` with a non-BCD digit b. The simulator treats
digits above 9 as zero. This observation comes from the simulator author
and still needs independent verification against HP hardware.

## Static evidence

I inspected the local PE32 file without running it. All addresses below
are hexadecimal virtual addresses with image base `400000`. Key IDs and
operation indexes are decimal. Only calculator program codes use octal.
The SHA-256 of `ref/HP9100B/HP9100B.exe` is
`303678f0e0b00f1448c75e3309abaa0c949b1d57a6c580e460c8c5de6e79a8bf`.

* At `4BAACD..4BAAFF` the program execution path reads an entry from a
  register with a 56-byte stride and a 4-byte offset per step, translates
  the code through the table at `4C89C4` (pointer at `4C9C70`) and calls
  `4BC128`. Another caller at `4BBB9E` passes a pending key ID.
  The program entry path at `4BC198..4BC1C5` uses the reverse mapping
  (pointer at `4C9C74`). The six-bit program codes represent keystrokes.
* The jump at `4BC200` dispatches by key ID via `4BC207`. The arithmetic
  cases pass an operation index to `4BC6D0`. It converts two 14-element
  register records (object offsets `6D0` and `698`) via `4BECA0` into x87
  extended values, then dispatches via the 13-entry table at `4BC73A`.
  Digit conversion at `490CF0..490D0B` masks to the low nibble and
  explicitly substitutes zero for values 10 through 15.
* The ordinary arithmetic paths below reach native x87 instructions.
  For example the unmodified sine path scales the operand using
  `4BC698` (1 or approximately π/180), then calls `403430` at `4BCB74`.
  The shared result path begins at `4BCF87` and calls `4BEAAC` to write
  the selected register at `4BD00C` or `4BD062`.

| Key | Program code (octal) | Key ID | Operation | Case address | x87 instruction |
| --- | --- | --- | --- | --- | --- |
| + | 33 | 59 | 4 | `4BC98F` | `4BCA28 FADDP` |
| − | 34 | 46 | 3 | `4BC8EB` | `4BC984 FSUBP` |
| ÷ | 35 | 20 | 1 | `4BC7D5` | `4BC848 FDIVP` |
| × | 36 | 33 | 2 | `4BC87B` | `4BC8E0 FMULP` |
| SIN | 70 | 29 | 7 | `4BCB38` | `403436 FSIN` |
| COS | 73 | 42 | 8 | `4BCC3B` | `403426 FCOS` |
| √ | 76 | 7 | 0 | `4BC76E` | `40346A FSQRT` |

This establishes that these calculations bypass HP firmware. It does
not rule out other tables or different implementations elsewhere in the
executable. No HP control-store image was identified.

## Supplied data files

Following filename resources through the Delphi calls identifies all
five supplied `.dat` files as graphics inputs. The loader at `48F808`
constructs a `TPngImage` (class name at `486E38`), and the one at
`48F9F0` constructs a `TBitmap` (class name at `427764`).

| File | String resource | Filename reference | Image loader call |
| --- | --- | --- | --- |
| `CR91B.dat` | `FE90` | `4BA2BA` | `4ABDE9` → `48F808` |
| `HPfncd.dat` | `FE93` | `4B686E` | `4B689A` → `48F808` |
| `HP9plig.dat` | `FE94` | `4C0846` | `4B2240` → `48F808` |
| `PM91B.dat` | `FEAF` | `4B7EF7` | `4B7F1B` → `48F808` |
| `HP9pgcd.dat` | `FEC2` | `4A6F27` | `4A6F3D` → `48F9F0` |

## Reproducing the trace

From the project root, use a Python environment with Capstone and pefile.
These are only needed for inspecting the local reference. The following
reads the two dispatch tables and samples the call path for octal 70.

```python
import struct
import capstone
import pefile

pe = pefile.PE("ref/HP9100B/HP9100B.exe", fast_load=True)
base = pe.OPTIONAL_HEADER.ImageBase
cpu = capstone.Cs(capstone.CS_ARCH_X86, capstone.CS_MODE_32)

def word(address):
    return struct.unpack("<I", pe.get_data(address - base, 4))[0]

def inspect(address, length):
    for ins in cpu.disasm(pe.get_data(address - base, length), address):
        print(f"{ins.address:06x} {ins.mnemonic} {ins.op_str}")

key = word(word(0x4C9C70) + 4 * 0o70)
print("Key ID", key)
inspect(word(0x4BC207 + 4 * key), 12)  # EDX carries operation 7
inspect(0x4BC6D0, 0x6A)
inspect(word(0x4BC73A + 4 * 7), 0x47)
inspect(0x403430, 0x0D)
inspect(0x490CF0, 0x1C)
```
