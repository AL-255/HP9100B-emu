# HP 9100B flowcharts

[Open the 21-sheet vector edition](https://al-255.github.io/HP9100B-emu/charts/HP9100B-flowcharts.pdf)
or [follow the live machine](https://al-255.github.io/HP9100B-emu/).

## Drawing source and accuracy

Hewlett-Packard drawing D-09100-90370, August 1969, is supplied as
`ref/9100B_Flowchart_09100-90370_21pages_Aug69.pdf`. Each page contains a
single 10,319 × 6,989 grayscale scan. The [tracer](../tools/trace_flowcharts.py)
reads the native samples before any rescaling. It fits Bézier contours to
successive ink densities with Potrace. Text, signatures, arrows, hand
annotations, title blocks, tables and page borders are all paths. The page
orientation, cropping and dimensions follow the source.

The drawings preserve the original layout and handwriting. Contour
fitting smooths scan noise and quantizes shades of gray. The result is not
pixel-identical. Sheet 13 has two additional light layers to retain faint
pencil strokes. The same original lettering can still be ambiguous. See
[reconstruction notes](reconstruction.md) for the emulator's interpretation.

For a registration check, each source page and vector page was rendered at
4,400 × 2,981 pixels in grayscale. With values below 192 counted as ink,
99.96% of the original ink pixels had a vector ink pixel at the same position
or within the eight adjoining pixels. The reverse measurement was 99.95%.
These measurements check alignment, not transcription or circuit correctness.

## Mapping a clock to a box

The [coordinate files](../web/charts) store sheet, center X, center Y,
width and height in the 4,400 × 2,981 preview coordinate system, measured
from the top left. They describe the box border. The address and decision
diamond usually sit outside it.

| Sheets | Contents | Address key |
| --- | --- | --- |
| 1 | All 62 populated control states | Two octal digits |
| 2–18 | All 512 main ROM words | Primary and secondary octal pairs |
| 19 | ROM program steps | 20·00 through 37·17 |
| 20 | Transfers and constants | 00·00 through 17·17 |
| 21 | Drawing index | All 512 main ROM addresses |

Repeated depictions use one representative box per address. For example,
24·11 uses the program control sheet. The table coordinates include blank
cells. Tables share addresses with executable words and remain available
as complete drawings.

The highlight is the state **before** the next clock. Control advances by
one call to `machine_tick` in the browser or `Machine.tick()` in Python. Main ROM advances at least once and stops
at the next A clock, even if the address has not changed. Until then the
main marker stays on the calling instruction while the address lines may
temporarily hold a counter, vector or constant pointer.

## Live rendering

The browser loads [two WebAssembly modules](../web/wasm/). The worker owns
the CPU. Each visible pane gets its own instance of the same compiled
renderer. The browser forwards
controls and timestamps, fetches the required drawings and copies the
finished RGBA buffers to the canvases.

The live view uses 4,400 × 2,981 grayscale images generated from the
vector sheets. The build packs pairs of four-bit samples and skips white
areas. The [sampler](../web/wasm/sheet.c) decodes each drawing and averages
successively smaller versions to retain fine lines in the overview.
The two most recent sheets in each pane can be displayed together during
a page change. The [compositor](../web/wasm/renderer.c) caches stationary
backgrounds and draws the route, marker, shadows and local feathering.
At large magnifications the live view has a finite resolution. Select a
sheet number to open the full SVG, or **All sheets** to inspect the PDF.

The viewer fetches sheets only as needed. Closing the panel or switching
phone tabs stops drawing and clears the marker. Reopening can reuse the
renderer and its two decoded slots. The tab also keeps visited compressed
sheets, about 11 MiB for all 18, so an older sheet can be decoded again
without a network request.

The [memory policy](../model/memory-policy.js) is shared with the lid.
If a browser reports less than 4 GB of device memory, less than 256 MiB
of JavaScript heap headroom, or a previously discarded tab, the viewer
releases hidden renderers and limits compressed data to the three most
recent sheets. When memory estimates are unavailable, the viewer uses
the normal bounded cache. A memory pressure event clears inactive caches
in browsers that provide one.

## Following the arrows

The marker contracts to a ball, follows the ink and expands over the
next box. The viewer eases along the measured length of the connection,
rounding corners slightly. Long lines get more time, up to the playback
interval. Local view pans with the ball. A page change fades between the
exit and entry connectors. At delays below 40 ms the viewer traces the
connections behind the destination for one frame. Reduced motion keeps
the box on the current state without travel effects.

The `routes-*.json` files use the same coordinates as the boxes.
Each `source>target` contains the points between the two centers.
An empty list represents a straight wire. A `null` separates disconnected
portions of the drawing. A trailing break can use a `*>target` arrival
or a more specific `source>>target` arrival. A `source>*` departure
covers indirect dispatch. Some branches meet at the same destination.
The controller records the qualifier at the A clock before the instruction
changes the inputs. Suffixes `:1` and `:2` select the appropriate printed
branch when the first or second term was true.

## Reading the registers

The octal strip follows the live flip-flops at each displayed clock.
P and S are the primary and secondary PCB address fields, B is the
buffer, C and W select the character and word, F holds flags, U shows
the control address, and E is the auxiliary counter. The details open below
the sheets by default. Use **Registers** to hide or reopen them. The
binary values appear alongside the drawing's flip-flop numbers.

The core table shows all 40 words in three banks. Each row includes
D0–D9, E0, E1, G0, G1, IA1 and IA2. These are raw six-bit values with
sign and blank bits intact. Between IRDM and IWTM the selected cell
can read zero while its contents are in B. The CRT continues to show
the last completed register data. Reading the table issues no core pulses.

## Viewer controls

At widths of 960 CSS pixels and above, the two drawings follow the same
machine snapshot. On narrower screens the selected tab determines which
drawing to load. Each drawing has independent wheel and button zoom.
Each pane fits the entire page by default. **Local view** returns to the
last close-up for each ROM.

Each time **Flow Chart** opens, **Slow speed** starts with **Control clock**
selected and **Equivalent Clock Frequency** set to 10 kHz, one clock every
100 µs. If the measured maximum is lower, playback starts there. The
slider starts at 1 Hz. Every 100 slider increments multiply the frequency
by ten. The thumb snaps to the marked powers of ten when dragged. Tap a
label or press Page Up or Page Down to select a mark. The arrow keys
move one increment at a time, even next to a mark.

At page load a separate calculator runs display cycles to measure the
browser's throughput for control clocks and main instructions independently.
Each sample includes firmware execution, snapshot encoding and a round
trip through the worker channel. If the 3D viewer is still starting up
and delays a reply, the worker times a local copy of the snapshot instead.
The profiler increases the batch size up to 19,842 steps, then validates
the estimate with seven timed batches. It uses the second
slowest time and budgets 10 ms of each 16.67 ms frame for that work, leaving
room for drawing and input. The right endpoint uses the lower of the
measured limit for the selected step size and the nominal hardware clock.
If timing is unavailable the fallback is 20 steps
per frame. Measurements stay in this tab and leave the live machine untouched.

HP's [factory schematic](schematics.md#two-address-registers) gives a
nominal period of 840 ns per control clock, or about 1.19 MHz. At full speed
the scheduler alternates between batches of 19,841 and 19,842 clocks,
carrying the fractional clock forward for a total of 1,250,000 clocks
every 63 frames. In Main ROM mode the slider sets a target instruction
rate. The simulator stops each batch at the last complete instruction
that fits within the frame's control clock budget.

Above 60 steps per second the worker groups adjacent steps into a single
frame. At 90 steps per second the frames alternate between one and two
steps. At 1,200 steps per second each frame covers 20 steps. The worker
executes every clock in order and returns one snapshot with the route
taken. In larger batches it records each distinct directed connection
once. The viewer draws the connections on the final visible sheets and
updates the register tables and CRT once. Changed register values compare
the two displayed snapshots. **Step** always advances a single control
clock or main instruction, regardless of the selected frequency.

Playback continues across keyboard polls, busy warnings and unavailable
peripheral keys. Switching off stops the clocks. Switching on restores the
previous playback selection. A slow device or a sheet download can reduce
the 60 FPS target. Use **Pause** to stop on the current instruction or
control clock. While paused, Space advances one step.

The same key sequence drives normal and single-step execution. The released
display pass runs when latching a key. The emulator pauses with that key
down at 03·01. In PROGRAM, it holds the key through the two visits to
26·03. **Finish key** runs to the next keyboard poll. The worker yields
after each 65,536 control clocks so the panel can handle input. It retains
the live registers and any pending write-back across these intervals.
There is no limit on total program clocks. A ROM reconstruction error
still restores the last stable machine state.

During CONT the physical STOP key drives octal 41 on the keyboard lines.
The controller holds it through two visits to 26·03, where the ROM samples
the contacts. The firmware completes the current operation and returns
to the keyboard poll. This also works in Slow speed and while finishing a key.

## Rebuild

The compressed SVG files in `web/charts` are sufficient to build the
[website](../README.md#build-and-test-the-website). The build decompresses
them to ordinary SVG and assembles a PDF with one bookmark per sheet.
The [preprocessor](../web/wasm/prepare_sheets.py) also prepares sheets 1–18
for the live renderer. The viewer requests only the sheets it shows.

To retrace from the scan, put Potrace 1.16 on PATH and run the following
from the repository root with a Python virtual environment active.

```sh
python3 -m pip install PyMuPDF==2.3 numpy opencv-python-headless
python3 tools/trace_flowcharts.py ref/9100B_Flowchart_09100-90370_21pages_Aug69.pdf
python3 tools/vector_pdf.py web/charts HP9100B-flowcharts.pdf
python3 -m unittest tests.test_charts tests.test_stepping
```

Use `--sheets 13` on the trace command to replace a single sheet.
