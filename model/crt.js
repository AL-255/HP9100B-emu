// The slanted phosphor strokes are drawn on a single replaceable CRT texture.
const paths = {
  '0':'M0 0H24V44H0Z', '1':'M12 0V44', '2':'M0 0H24V22H0V44H24',
  '3':'M0 0H24V44H0M0 22H24', '4':'M0 0V22H24M24 0V44',
  '5':'M24 0H0V22H24V44H0', '6':'M24 0H0V44H24V22H0',
  '7':'M0 0H24V44', '8':'M0 0H24V44H0ZM0 22H24', '9':'M24 44V0H0V22H24',
  '-':'M3 22H21', '.':'M12 42V44', 'a':'M0 44V0H24V44M0 22H24',
  'b':'M0 0V44H24V22H0', 'c':'M24 22H0V44H24', 'd':'M24 0V44H0V22H24',
}

// Character centres in digit pitches from D9. HP 09100-90034, fig. 10:
// sign D9 . D8 D7 D6 _ D5 D4 D3 _ D2 D1 D0 _ sign E1 E0.
// The controller trims trailing blanks and the offline samples omit plus
// signs. Neither changes the physical positions of the remaining strokes.
export function registerGlyphs(text, program = false) {
  text = text.toLowerCase()
  const marks = []
  function place(glyph, x) {
    if (paths[glyph]) marks.push([glyph, x])
  }
  const floating = /^([+-]?)(.)\.(.{0,9}?) +([+-]?)(.{2})$/.exec(text)
  if (floating) {
    const [, sign, first, fraction, exponentSign, exponent] = floating
    // PROGRAM inhibits ZDSL, omitting the three extra spaces after
    // D6, D3 and D0. The two octal code digits stay at the right edge.
    const start = program ? 3 : 0
    place(sign, start-1)
    place(first, start)
    place('.', start+.75)
    for (let i = 0; i < fraction.length; i++) {
      place(fraction[i], start + 1.5 + i + (program ? 0 : Math.floor(i/3)))
    }
    place(exponentSign, 13.5)
    place(exponent[0], 14.5)
    place(exponent[1], 15.5)
  } else {
    // The CRT sweeps from right to left. Fixed point omits exponent
    // characters and grouping pulses. The decimal point takes half a pitch.
    let edge = 16
    for (let i = text.length-1; i >= 0; --i) {
      const width = text[i] === '.' ? .5 : 1
      place(text[i], edge - width/2)
      edge -= width
    }
  }
  return marks
}

function drawRegisters(ctx, rows, fading=false) {
  ctx.save()
  ctx.lineCap = ctx.lineJoin = 'round'
  ctx.strokeStyle = fading ? '#53eb74' : '#83ff99'
  ctx.shadowColor = fading ? '#38ff59dd' : '#35ff60a6'
  ctx.shadowBlur = fading ? 8 : 5
  ctx.lineWidth = 3
  rows.forEach((marks,row) => {
    for (const [glyph, x] of marks) {
      ctx.setTransform(1.49,0,-.22,1.49,148+48*x,64+130*row)
      ctx.stroke(new Path2D(paths[glyph]))
    }
  })
  ctx.restore()
}

function layer(width, height) {
  const canvas = document.createElement('canvas')
  canvas.width = width
  canvas.height = height
  return canvas.getContext('2d')
}

// Keep the live beam, its diffuse warm-up glow and the fading previous scan
// separate. The emulated registers can change while the phosphor decays.
export function crtDisplay(map, settings) {
  const ctx = map.image.getContext('2d')
  const glass = ctx.createLinearGradient(10,0,1014,448)
  glass.addColorStop(0,'#121b18')
  glass.addColorStop(.68,'#06130e')
  glass.addColorStop(1,'#081810')
  const scan = layer(1024,448)
  const residue = layer(1024,448)
  const halo = layer(512,224)
  const reduced = globalThis.matchMedia?.('(prefers-reduced-motion: reduce)')
  let powered = true, started = false, previous, lit
  const persistence = .72
  let time = 0, duration = 0, tail = 0, needsHalo = true
  let focus = 0, glow = 0, initialFocus = 0, initialGlow = 0

  function paint() {
    ctx.fillStyle = glass
    ctx.fillRect(0,0,1024,448)
    if (tail > 0) {
      ctx.globalAlpha = tail
      ctx.drawImage(residue.canvas,0,0)
    }
    // Keep a faint halo around the focused beam after the tube warms up.
    const bloom = glow + (1-glow)*focus*.25
    if (bloom > 0) {
      if (needsHalo) {
        halo.clearRect(0,0,512,224)
        halo.filter = 'blur(2.4px)'
        halo.drawImage(scan.canvas,0,0,512,224)
        needsHalo = false
      }
      ctx.globalAlpha = bloom
      ctx.drawImage(halo.canvas,0,0,1024,448)
    }
    if (focus > 0) {
      ctx.globalAlpha = focus
      ctx.drawImage(scan.canvas,0,0)
    }
    ctx.globalAlpha = 1
    map.needsUpdate = true
  }

  function transition(on, instant) {
    time = 0
    initialFocus = focus
    initialGlow = glow
    duration = instant ? 0 : on ? 3.6 : 1.5
    if (!duration) {
      focus = on ? 1 : 0
      glow = tail = 0
    }
  }

  // A new reading excites only the positions it scans. Store the outgoing
  // glyphs on a separate layer, retaining older traces at their current
  // brightness even if several keys are pressed during the decay.
  function afterglow(next) {
    const outgoing = lit.map((marks, row) => marks.filter(([glyph, x]) =>
      !next[row].some(([symbol, position]) => symbol === glyph && position === x)))
    if (!outgoing.some(marks => marks.length)) return
    if (tail) {
      residue.globalCompositeOperation = 'destination-in'
      residue.globalAlpha = tail / persistence
      residue.fillRect(0,0,1024,448)
      residue.globalCompositeOperation = 'source-over'
    } else {
      residue.clearRect(0,0,1024,448)
    }
    residue.globalAlpha = focus
    drawRegisters(residue,outgoing,true)
    residue.globalAlpha = 1
    tail = persistence
  }

  function write(rows) {
    if (!powered) return
    const reading = [settings.mode, ...rows].join('\n')
    // Repeated firmware clocks usually don't change a single stroke.
    if (reading === previous) return
    const next = rows.map(text => registerGlyphs(text, !settings.mode))
    if (!started && rows.some(Boolean)) {
      started = true
      transition(true, reduced?.matches)
    } else if (previous && !reduced?.matches && focus > 0) {
      afterglow(next)
    }
    previous = reading
    lit = next
    scan.clearRect(0,0,1024,448)
    drawRegisters(scan,lit)
    needsHalo = true
    paint()
    return true
  }

  function power(on, rows, instant=false) {
    if (powered === on && !instant) return
    powered = on
    transition(on, instant)
    if (on) {
      started = true
      previous = undefined
      write(rows)
    } else if (instant) paint()
  }

  function smooth(t, from, to) {
    const x = Math.min(1, Math.max(0, (t-from)/(to-from)))
    return x*x*(3-2*x)
  }

  function update(seconds) {
    if (!duration && !tail) return false
    if (tail) {
      tail *= Math.exp(-3.5*seconds)
      if (tail < .012) tail = 0
    }
    if (duration) {
      time += seconds
      const t = Math.min(1,time/duration)
      if (powered) {
        // A dim diffuse trace appears before the beam comes into focus.
        focus = initialFocus+(1-initialFocus)*smooth(t,.26,.94)
        glow = (initialGlow+(.92-initialGlow)*smooth(t,.08,.60))*(1-smooth(t,.58,1))
      } else {
        // After cutoff, a weaker diffuse component outlasts the sharp beam.
        const fade = Math.exp(-2.8*t)*(1-smooth(t,.70,1))
        focus = initialFocus*Math.exp(-5.8*t)*(1-smooth(t,.75,1))
        glow = (initialGlow+initialFocus*.75*(1-Math.exp(-14*t)))*fade
      }
      if (t === 1) duration = 0
    }
    paint()
    return duration > 0 || tail > 0
  }
  return {write,power,update}
}
