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
one call to `Machine.tick()`. Main ROM advances at least once and stops
at the next A clock, even if the address has not changed. Until then the
main marker stays on the calling instruction while the address lines may
temporarily hold a counter, vector or constant pointer.

At widths of 960 CSS pixels and above, the two drawings follow the same
machine snapshot. On narrower screens the selected tab determines which
drawing to load. Each drawing has independent wheel and button zoom.
Each pane fits the entire page by default. **Local view** returns to the
last close-up for each ROM.
**Control clock** is the initial step size. **Slow speed** follows the
browser frame clock with an adjustable interval of 0.0167 to 1 second.
At the minimum the viewer targets 60 steps per second. It waits for the
worker and visible sheets before requesting another step, so a slow
device or a sheet download can reduce that rate. Playback continues
across keyboard polls. Use
**Pause** or Space to stop on the current instruction or control clock.

The same key sequence drives normal and single-step execution. The released
display pass runs when latching a key. The emulator pauses with that key
down at 03·01. In PROGRAM, it holds the key through the two visits to
26·03. Finish runs to the next keyboard poll. A failed or timed-out
sequence restores the preceding stable machine state.

## Rebuild

The compressed SVG files in `web/charts` are sufficient to build the
[website](../README.md#build-and-test-the-website). The build decompresses
them to ordinary SVG and assembles a PDF with one bookmark per sheet.
The viewer requests only the sheets it shows.

To retrace from the scan, put Potrace 1.16 on PATH and run the following
from the repository root with a Python virtual environment active.

```sh
python3 -m pip install PyMuPDF==2.3 numpy opencv-python-headless
python3 tools/trace_flowcharts.py ref/9100B_Flowchart_09100-90370_21pages_Aug69.pdf
python3 tools/vector_pdf.py web/charts HP9100B-flowcharts.pdf
python3 -m unittest tests.test_charts tests.test_stepping
```

Use `--sheets 13` on the trace command to replace a single sheet.
