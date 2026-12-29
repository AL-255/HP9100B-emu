<img src="web/icon.svg" width="288" alt="HP 9100B programmable calculator">

# HP 9100B firmware emulator

[Open the HP9100B Virtual Museum](https://al-255.github.io/HP9100B-emu/)

This is an executable reconstruction of the two interacting state machines in
the HP 9100B. One call to `Machine.tick()` advances the control board by one
clock. Its outputs gate the main ROM, step registers, and issue read and
write pulses to magnetic core. Calculations, including square roots and
transcendental functions, run through those states using decimal digits.

The control ROM comes from HP's drive-line matrix. All 512 main ROM addresses
have symbolic entries transcribed from the August 1969 flowcharts. The
available drawings leave some bits ambiguous. **There is no verified
512 × 64 binary image or hardware timing comparison.** See the
[reconstruction notes](docs/reconstruction.md) for the choices that affect
execution.

## Operate the 3D calculator

Choose **Keyboard** for a straight-on view. Click **2 ↑ 3 +** and look for
**5** on the middle CRT row, the Y accumulator. The computer keyboard also
works. Enter lifts the stack, Backspace clears X and Escape clears the
calculator. Click a switch to change modes. In fixed-point mode, drag
the decimal wheel up for more places or down for fewer. The CRT updates
as you cross each digit. The camera stays still until you release the
wheel, when it snaps to the nearest digit.
You can also scroll, click to add one place, or Shift-click to subtract one.

Sound is on by default. Some browsers wait for the first click, tap or
keystroke before playing audio. Use the speaker beside **Flow Chart** to
mute or restore sound. Switching off power silences the 60 Hz transformer
hum. The keys, toggle switches and decimal wheel still make sound.

To test the error lamp, press **1**, **CHG SIGN**, then **√x**. An amber
rectangle lights up to the left of the CRT. Press **CLEAR x** to clear it.

The 3D calculator requires WebGL 2. Drag to rotate and scroll or pinch to
zoom. The power switch blanks the CRT and preserves memory.
The browser runs a WebAssembly emulator in a worker. Fixed-point
rounding is approximate. The card reader and printer are unavailable.

### Saved machine

When you return in the same browser, the emulator restores the registers,
core memory, programs, switches and clock settings. A running program
resumes from its last saved clock. A paused **Flow Chart** stays paused.
The emulator saves each keypress as you enter it. If you refresh while
typing, it resumes from the last confirmed clock and applies any remaining
keys in order. It also saves periodically during continuous execution
and when you leave.

The museum requests persistent storage and keeps the save on this device.
If the browser declines, it can still save locally but may reclaim the
space. Blocking site storage prevents saving. Open
[About](https://al-255.github.io/HP9100B-emu/#about) to check storage
status or choose **RESET** and confirm to erase the saved machine and
restart with the default settings. If another tab changes the save,
reload before continuing in the older tab.

### Programs and clock speed

Programs can run for any number of clocks. To try a loop, press **CLR**
and **END**, switch to PROGRAM and enter **1 + GO TO 0 0**. Switch to
RUN, press **END** and then **CONT**. Press **STOP** to return to the
keyboard with the count in Y. You can open **Flow Chart** mid-program.

The CPU starts at the HP 9100B's **1.19 MHz** clock (840 ns per control
clock) or your device's measured limit if slower. Open **Flow Chart** to
change the frequency, even during a program. The setting stays in effect
when you close the panel. Check **Unlimited clock frequency** below the
slider to run as fast as your device allows. Uncheck it to restore the
selected rate.

### Inside the calculator

To explore the hardware, choose **Open lid**, then **Inside**. Drag to
orbit the assembled chassis, or zoom in to see the boards in place. Opening
the lid switches off power. The lid stays closed while the viewer prepares
the electronics and uploads them to the GPU. The full assembly stays visible
as the lid moves. Close it and flip the power switch to resume.

The browser loads the interior and flowchart drawings on first use. When
memory permits, the tab keeps the assembled interior and visited sheets
for quick reopening. On devices reporting less than 4 GB of memory or
little available JavaScript heap space, it releases the closed interior
and hidden drawing buffers and keeps only three compressed sheets.

The component layout is illustrative. See the [3D model](model/) for the
standalone viewer and the [board notes](docs/schematics.md) for the wiring
used by the emulator.

## Follow the flowchart

**Flow Chart** starts continuous playback at the current CPU frequency.
Choose **Pause**, then click **7**. The machine runs its normal
released-key display pass, latches the key, and pauses at the keyboard poll
on sheet 3. Press **Step** or Space twice. With **Control clock** selected
by default, it takes two clocks for the main ROM to go from `03·01` to
`00·03`. Without a key it takes the other path, to `00·01` on sheet 2.

On a wide screen both ROMs are visible. Choose **Main instruction** or
**Control clock** to set the step size. On a phone, the two tabs select
both the drawing and the step size. Each ROM opens on its full sheet.
Choose **Local view** for a close-up. Scroll over a drawing or use its
**−** and **+** buttons to zoom. Each ROM remembers its own zoom.

* **Slow speed** resumes continuous playback. **Equivalent Clock Frequency**
  ranges from 1 Hz to the lower of your browser's measured limit and the
  [HP 9100B's nominal 1.19 MHz clock](docs/schematics.md#two-address-registers).
  It counts control clocks per second on both ROM views. Above 60 Hz the
  viewer combines steps and draws the route once per frame.
  A single keypress takes thousands of clocks, so at very low rates
  reopen the panel to increase the speed or choose **Finish key**.
* The slider snaps to powers of ten. Tap a tick label to select that rate,
  use Page Up or Page Down to jump between ticks, or use the arrow keys
  for fine adjustments. Choose a low rate to watch the ball follow each arrow.
* The flip-flop and core memory tables open below the sheets by default.
  Select **Registers** to collapse or reopen them.
  The strip shows the eight register groups in octal. The caption above it
  identifies the Main ROM routine, including when a phone shows Control.
* **Key Polling** lights green when the calculator can accept a key.
  If you press another key too early, the current operation continues
  and the extra press is ignored. During **CONT**, the program can still
  sample **STOP**. Calculator keys and warnings leave
  **Slow speed** running at the selected frequency. Use **Pause** to stop.
* **Main ROM** advances to the next instruction boundary. A loop can return
  to the same box. The elapsed clock count still changes.
* **Control** advances one clock on sheet 1. The main address stays on the
  calling box during memory pulses, constant fetches and other internal
  sequences. Switching levels by itself advances neither clock nor program.
* **Finish key** runs to the next keyboard poll. Choose **Pause** to
  inspect a program along the way. Closing **Flow Chart** lets the
  calculator continue normally, including any pending memory write. The
  calculator's physical STEP PRGM key remains a separate program function.

The sheet number opens the entire SVG. **All sheets** opens the
[21-sheet vector PDF](https://al-255.github.io/HP9100B-emu/charts/HP9100B-flowcharts.pdf)
at the current page. The [drawing notes](docs/flowcharts.md) describe
the coordinate map, source fidelity and reproduction procedure.

## Run from the command line

From the repository root, use Python 3.10 or newer. The emulator and tests
use only the standard library.

```sh
python3 -m hp9100b 12 UP 3 +
python3 -m hp9100b 99 SQRT
python3 -m hp9100b 35 SIN
python3 -m hp9100b --rad 0.5 COS
python3 -m hp9100b --program 12 UP 3 '*' STOP
python3 -m hp9100b --keys
```

The first command leaves 15 in **Y** and 3 in **X**. On this calculator
`UP` copies X to Y and pushes Y to Z. Binary arithmetic replaces Y and leaves
X available for reuse. Use `DOWN` to move the result to X. The register
readout uses a signed mantissa and a separate signed decimal exponent.
`+1.5  +01` means 15. It shows the stored digits, including any blanking,
without rounding the two guard digits into the display.

* Each keyboard session starts with zeroed core, clocks through startup, and
  presses `CLR`. The original core retained its contents without power.
* `1.23` expands to `1 DEC 2 3`. Use `CHS` to change sign. `EXP` enters an
  exponent and `EX` computes the exponential function. Quote shell
  metacharacters such as `'*'` and `'Y->()'`.
* `--program` switches to PROGRAM, enters the keys using the learn routine,
  switches back to RUN, presses `END` to rewind, and presses `CONT`. Include a
  terminating `STOP` or `END` for a program that finishes on its own.
  Execution is unlimited by default. Use `--limit N` to set an optional
  clock budget per wait while debugging.
* Degrees are selected by default. `--rad` selects radians.

## Follow the clocks

```sh
python3 -m hp9100b --trace --clocks 8
python3 -m hp9100b --trace 9 UP 9 + 2>addition.trace
```

`--clocks` starts at the power-up circuit with no key presses. The trace goes
to standard error, one line per clock before the edge. The first column
counts clocks in decimal. The next two are the octal control address and
the main ROM address. HP writes the latter as **two separate octal fields**
`PPSS`, with five primary bits and four secondary bits. Then come B, C,
W, F, E and the active rope lines. A vertical bar at state 00 introduces
the main qualifier and candidate instructions. An inhibited exit skips
those instructions.

```python
from hp9100b.machine import Machine
from hp9100b.rom import addr

cpu = Machine()
cpu.run_until(addr("0301"))          # keyboard poll
for key in ("CLR", "9", "UP", "9", "+"):
    cpu.press(key)
print(cpu.core.display("Y"))         # +1.8  +01
print(cpu.core.read_register("Y"))   # D0..D9, E0, E1, G0, G1

cpu.pins["YRUN"] = False             # PROGRAM
cpu.press("2")
cpu.pins["YRUN"] = True              # RUN
cpu.press("END")
cpu.press("STEP")
```

## Check the reconstruction

```sh
python3 -m unittest
python3 -m tests.diagnostic
```

The unit and integration suite includes the January 1971 service manual's
performance checks for arithmetic, trigonometry, logarithms, accumulators,
coordinates, storage and nested returns. The longer command loads the
two sides of HP diagnostic 09100-76501 into core and runs in radians.
It checks the three pauses for each digit from 0 through 9 and the
return to 0. One pass takes about 42 million emulated clocks.

## Build and test the website

The [browser CPU](web/wasm/machine.c) advances one rope clock per tick.
Its [table generator](web/wasm/generate_rom.py) reads the same PCB and rope
listings, core address decoder, constants and programs as the Python machine.
The [front panel](web/wasm/controller.c) handles the key cycle, switch
inputs, display, debugger and rollback in the same WebAssembly instance.
A separate disposable instance calibrates playback at startup.
The [sheet renderer](web/wasm/renderer.c) uses a second WebAssembly module
for the page image, camera, animated markers and merged paths. See
[Live rendering](docs/flowcharts.md#live-rendering) for image resolution
and caching details.

With Node.js 24, npm and Python 3.14 installed, run from the repository root
in a Python virtual environment. The build uses Zig as the C compiler
and PyMuPDF for the vector book.

```sh
python3 -m pip install -r web/requirements.txt
npm ci --prefix model --ignore-scripts
npm ci --prefix web --ignore-scripts
npm --prefix web run build
npm --prefix web start
```

Open [localhost:9101](http://127.0.0.1:9101/). The static site in
`web/dist` includes the compiled firmware, 3D viewer and Michroma font.
Rebuild after editing the sources. To exercise the 3D calculator in
Chromium, use a second terminal from the repository root.

```sh
python3 -m unittest discover -s tests -p 'test_wasm*.py'
cd web
npx playwright install --only-shell chromium
npm test
SITE_URL=https://al-255.github.io/HP9100B-emu/ npm test
```

[GitHub Actions](https://github.com/AL-255/HP9100B-emu/actions/workflows/pages.yml)
runs the Python tests, HP diagnostic and browser checks on pull requests and
pushes to `main`. Only successful builds from `main` publish to GitHub Pages.
The diagnostic runs separately on PyPy while CPython 3.10 and 3.14 run
the test suite. CI caches the vector PDF and the interactive sheet data
separately. A local build regenerates both.

Run `npm --prefix web run benchmark` after building to time the compiled
modules in Node. The test measures the idle display loop with debugger
snapshots, then draws the same moving control marker in both views at
two resolutions. Actual playback also includes worker messages, canvas
upload, updates to the register tables and the browser's refresh limit.

## Sources and limits

* [Board wiring and control ROM](docs/schematics.md) documents the two
  address registers, toroids, qualifier matrix and core sequencing.
* [Reading the reconstructed firmware](docs/reconstruction.md) explains
  the assembly files, return vectors, inferred signals and host inputs.
* [Static disassembly of the supplied Windows simulator](docs/reference.md)
  follows key dispatch and arithmetic into x87 instructions. The simulator
  helped check key codes. Its native arithmetic cannot verify HP's
  internal execution or guard digits.

The command line inspects core directly. CRT deflection, the magnetic card
transport, printer, plotter, and analog keyboard timing are outside the
model. The diagnostic bypasses the card reader. Results for unusual
nondecimal characters, switch combinations, error cases and peripheral
instructions need further hardware comparison. The local reference PDFs and
Windows software under `ref/` are unnecessary to run the emulator.
