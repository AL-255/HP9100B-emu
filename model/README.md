# Interactive HP 9100B

The [virtual museum](https://al-255.github.io/HP9100B-emu/) connects the 3D model to the firmware emulator. For the offline model with sample readings, run `npm ci` and `npm run build` from this directory, then open **HP9100B.html**. Open the lid and choose **Export GLB** to save **HP9100B.glb** with the electronics, 67 key press clips and two lid clips. It uses metres, Y up, with the operator facing the +Z side. The closed machine measures about 406 × 487 × 210 mm (width × depth × height).

Flip the power switch on to see the CRT warm up. A soft green trace sharpens over 3.6 seconds. During normal operation, outgoing digits leave a soft green trace. It fades over about a second, even if you press more keys. Switching off leaves an afterglow for 1.5 seconds. The timings and phosphor color are visual estimates. Reduced motion makes the transitions immediate.

Sound is on by default. Some browsers wait for a click, tap or keystroke to start playback. Click the speaker to mute or restore sound. Each key accelerates down over 20 ms and returns over 85 ms. The key sounds model a beam spring without a solenoid. The wheel clicks as you cross each detent, even before you release it.

The [WAV files](sounds/) include edited mechanical effects generated with Sound and a synthesized 60 Hz transformer loop. The museum loads them at startup. The standalone HTML embeds them for offline playback. GLB animations are silent.

Floating-point readings reserve all ten mantissa positions even when the firmware blanks digits. The exponent stays at the right. Fixed-point readings align to the same right edge. In PROGRAM the three extra spaces between groups disappear. See HP service manual 09100-90034, figure 10, and the display spacing gates on sheet 2 of the factory instruction board drawings.

Choose **Open lid** to switch the machine off, blank the display immediately and raise the standard sloping cover. It stays off when you close it. The CRT, deflection amplifiers and power supply lift with it. The keyboard, magnetic card reader and banks of plug-in boards stay on the base. Choose **Inside** for a closer view. The lid can reverse direction during travel. The viewer respects the browser's reduced motion preference.

![Open 9100B showing the CRT, power supply and logic chassis](open.jpg)

All 12 B-series cards (B1–B6, B8, B9 and B11–B14) stay installed, including the ROM stack beneath the motherboard. The five tall cards (B1–B5) are about 114–119 mm high. Their tongues seat about 6 mm into the sockets on B6. Each card has two matching wedge levers, both folded up. The blue, red and ivory levers match the guides on the end plates.

The lower casting has a recessed floor for the ROM boards, which extend under the keyboard. The top and the display bezel share a shallow 1.6 mm crown. Four vents pass through the rolled rear edge. Drag to orbit the assembled machine. Scroll or pinch to zoom.

Under the reader shelf, a retaining spring holds the CRT against the display surround. The viewer uses a small generated reflection map on the glass bell. The tube and the A20 power supply extend to the rear of the lid. The supply carries a clamped filter capacitor, three fuse holders and an upright regulator board. A folded aluminum shelf supports the blue transformer. The shelf profile, tube contour, fittings and lettering are estimates from photographs and the service manual.

The viewer starts with the exterior only. **Open lid** shows **Loading…** while the viewer builds the electronics, compiles shaders and uploads the meshes and textures. The lid stays seated until the GPU finishes. The viewer uses the same geometry, shadows and resolution throughout opening and closing. Ambient occlusion around keys, recessed panels and board components is baked into the model.

Once the lid seats, the viewer detaches the electronics from the scene. When memory permits, reopening reuses the same assembly and GPU resources. A closed GLB export contains only the exterior. The offline HTML embeds the code for these parts so it can run without a network connection.

Orbit below the calculator to see the removable cover, four recessed rubber feet and 18 round air inlets. The inlets pass through the casting and the chassis tray. A downward-facing shadow at the ROM rack represents the dark cavity visible through them.

With the lid open, look along the right end of the keyboard. The decimal wheel drives a brass wiper across a fixed ten-position switch wafer. At the back left, the two-piece A20J27 plug sits on B9. Its wire bundle branches to the CRT amplifier sockets. The connector and leads follow service manual figures 7 and 29 and sheet 2 of Tony Duell’s wiring drawings. Wire colors and bends behind the boards are estimates.

Two bone rigs animate the cables in the viewer and both GLB lid clips. The 17-wire loop bends between the fixed plug and the moving hinge. The three transformer leads flex between their clamps as the lid tilts. The harnesses use estimated lengths and bends, with each pose tied to the hinge angle so the lid can reverse partway through travel.

The casing, dished keycaps, key travel and opening angle are visual estimates. The traces follow visible copper on the photographed faces. Board dimensions, component locations, connector alignment and obscured areas are estimates from photographs and service drawings. The model omits undocumented rear traces and internal routing. It has no electrically verified PCB layout. The optional printer and external cables are omitted. The standalone viewer starts with sample CRT readings and has no arithmetic or magnetic card simulation.

Above the diagonal crease, both side walls lean inward about 12° from vertical. The lower walls keep their original 1.6° slope. Studio lights pick out the fine grain of the matte enamel. The viewer uses WebGL multisampling when available. On devices with a stencil buffer, the case and moving lid cast a shadow across the tabletop. Other devices keep the soft contact shadow.

![Closed HP 9100B in the standalone viewer](preview.jpg)

![Tapered keys with dished tops and angular lowercase a through f legends](keys.jpg)

## Preview from source

From this directory with Node.js 18+ and Python 3 installed, run

```sh
npm ci
npm start
```

Open [localhost:9100](http://127.0.0.1:9100/). Run `npm run build` to regenerate the self-contained HTML. **Export GLB** saves the current control settings and CRT contents. With the lid closed it saves the exterior and key clips only. Open the lid before exporting to include the electronics, board descriptions and lid animations. The full GLB uses `EXT_mesh_gpu_instancing` for repeated components. The camera, lighting and live CRT effects stay in the viewer. The red channel of the packed board texture carries the etched foil relief for GLB viewers that support `EXT_materials_bump`.

* Drag to orbit, right-drag to pan, scroll or pinch to zoom. Choose **Keyboard** for a straight-on view.
* Press and hold any key, including **RECORD** and **ENTER** at the card reader. Click switches to toggle them.
* Drag **DECIMAL DIGITS** up or down. In fixed-point mode the CRT updates at each detent. The camera locks until release, and the wheel snaps to the nearest of ten positions. You can also scroll over it, click to increment or Shift-click to decrement.
* The computer keyboard supports digits, a–f, arithmetic operators, decimal point, Enter (↑), Backspace (clear X) and Escape (clear).

## Circuit board artwork

![Control ROM windings on B1](control-rom.jpg)

The B1 model shows the 29 wound ferrite rings. B6 includes both diode banks and the socket contacts. The B2 and B5 cards share their board artwork. B3 and B4 use separate perspective corrections for each photographed face, with matching connector fingers and drill locations. Compare the [B3 solder side](b3-solder.jpg) and [B4 solder side](b4-solder.jpg) with [Douglas W. Jones’s photographs](https://homepage.cs.uiowa.edu/~jones/core/hp9100b/). Traces that vanish beneath the B3 transistor flanges stop where the photographs become ambiguous.

Run `npm run test:fit` to check board dimensions and seating, the folded ejectors, the selector, the space below B6, bezel depth, roof curvature, harness length, clearance at sampled lid angles and sightlines through the vents.

Run `npm run test:routing` with Node 22 or newer after changing the artwork. The test checks exposed centerline crossings and connector counts. On B3 and B4 it also checks solder lands, exposed loose ends and alignment between faces. It excludes buried B6 wiring. Trace widths, copper fills and electrical connectivity still require independent review.

## Connecting a controller

Import `HP9100B` from `machine.js` in a browser with Three.js and its addons mapped as in `index.html`. The class extends `THREE.Group`. The included viewer already exports its instance as `model`.

```js
model.addEventListener('press', ({id}) => console.log('down', id))
model.addEventListener('release', ({id}) => console.log('up', id))
model.addEventListener('change', ({id, value}) => console.log(id, value))
model.addEventListener('lid', ({open}) => console.log('opening', open))
model.setDisplay('+1.000000000  +00', '+2.000000000  +00', '+3.000000000  +00')
model.setErrorLamp(false)
```

- Supply strings in Z, Y, X order. Positive signs occupy a blank position. Turning power off preserves the last visible scan for the afterglow. Calls to `setDisplay` while off update the next reading without repainting the fading digits.
- Pass the controller's error signal to `model.setErrorLamp(on)` even when the CRT rows are unchanged. The amber outline to the left of the CRT goes dark immediately when power is switched off.
- `model.press(id)` and `model.release(id)` drive momentary keys. Call `model.update(elapsedSeconds)` before rendering. Its return value indicates whether another frame is needed. For on-demand rendering, listen for `display` and the four events above.
- `await model.setLidOpen(true)` switches power off through the usual `change` event if necessary, loads the electronics and starts raising the lid. Pass `false` to lower it. The `lid` event reports the new target, `model.lidOpen`. The current `model.lidProgress` runs from 0 (closed) to 1 (open) over a nominal 1.05 seconds. The viewer limits the hinge advance on slow frames.
- While loaded, `model.interior.cards` maps each of the 12 B-series IDs to a group with `userData.card` metadata. In the GLB this is stored in `extras.card`. Release any external references when the lid closes. The model sets `interior` back to `null`.
- `model.animationClips()` includes the clips from `model.keyClips()` plus **Open lid** and **Close lid**. Play one lid clip at a time and hold its final frame in a GLB viewer.
- `model.setControl(id, value)` sets a switch or wheel. Boolean true selects radians (`angle`), fixed point (`format`), on (`power`) or run (`mode`). The `digits` wheel wraps from 9 to 0.
- `model.controls.get(id).part` locates a control. In GLB, use each node's extras (`id`, `kind`, `legend`). Playback and hit testing are up to the importing application.
- The 65 keyboard IDs in `layout.js` follow the emulator mnemonics. `STEP` is the physical key for the internal LN10 code. Translate `X<-()` to the shared `HYPER` code when sending a key to the core. Handle the card reader's `RECORD` and `ENTER` separately.

## References

The error lamp's position and dimensions are estimates from [AnalogMiko's close-up of the illuminated 9100B panel](https://analogmiko.com/static/HP9100B/9100_05-1024x683.jpg). The [9100B operating manual, p. 21](https://hp9100.info/wp-content/uploads/2018/06/HP_ModNr9100B_Operating_and_Programming.pdf#page=31) describes the error conditions.

The [HP Memory Project photograph of the open 9100B](https://www.hpmemoryproject.org/pict/timeline/dave_cochran/hp9100b_open_hr.jpg) and [HP service manual 09100-90034](https://hpmuseum.net/exhibit.php?hwdoc=50), figures 4–8, 18, 20, 23 and 29–30, guided the internal assemblies. B numbers follow the [schematic board numbers](../docs/schematics.md). A numbers identify service assemblies. B2 and B5 are two copies of service part A2.

[The solder side of the ROM assembly](https://www.pa4tim.nl/wp-content/uploads/2012/11/9100pcbonder2.jpg) and the [University of Iowa memory card photographs](https://homepage.cs.uiowa.edu/~jones/core/hp9100b/) guided the reverse-side artwork.

The [AnalogMiko repair photos](https://analogmiko.com/content/HP9100B_Repair/) and [PA4TIM teardown](https://www.pa4tim.nl/diversen-onderwerpen/hp-9100b-calculator/) show the individual boards, component rows and transport. [AnalogMiko’s view of the back of A20](https://analogmiko.com/static/HP9100B/9100_06-1024x683.jpg) guided the full-width aluminum support, its edge cutouts and the wiring behind the transformer. The [University of Iowa close-ups](https://homepage.cs.uiowa.edu/~jones/core/hp9100b/) document the 9100B's split memory assembly. The [Trinity College catalogue, page 2](https://treasures.scss.tcd.ie/hardware/TCD-SCSS-T.20121208.016/TCD-SCSS-T.20121208.016.pdf#page=2) identifies the seven upright cards and describes the changes from the 9100A.

The [HP Memory Project front view](https://www.hpmemoryproject.org/pict/timeline/dave_cochran/hp9100b_hr.jpg) and [Smithsonian photograph](https://www.si.edu/object/hewlett-packard-9100b-desktop-electronic-calculator%3Anmah_1417338) guided the legends, colors and proportions. The [ESoCoP 9100B](https://www.esocop.org/images/models/695-2.jpg) and [PA4TIM photograph](https://www.pa4tim.nl/wp-content/uploads/2012/11/hp9100B_1.jpg) guided the visor, recessed CRT surround and tapered base. Additional references include the [HP side](https://www.hp.com/hpinfo/abouthp/histnfacts/museum/personalsystems/0021/images/0021rightside.jpg) and [rear](https://www.hp.com/hpinfo/abouthp/histnfacts/museum/personalsystems/0021/images/0021back.jpg) photos of the related 9100A, plus HP service manual 09100-90034, figures 29–30. Geometry, markings and textures are generated locally.
