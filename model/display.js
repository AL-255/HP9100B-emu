import * as THREE from 'three'
import { box, finish, group, label, loft, material, mesh, plate, texture } from './parts.js'

// The slanted phosphor strokes are drawn on a single replaceable CRT texture.
const paths = {
  '0':'M0 0H24V44H0Z', '1':'M18 0V44', '2':'M0 0H24V22H0V44H24',
  '3':'M0 0H24V44H0M0 22H24', '4':'M0 0V22H24M24 0V44',
  '5':'M24 0H0V22H24V44H0', '6':'M24 0H0V44H24V22H0',
  '7':'M0 0H24V44', '8':'M0 0H24V44H0ZM0 22H24', '9':'M24 44V0H0V22H24',
  '-':'M3 22H21', '.':'M0 42V44', 'a':'M0 44V0H24V44M0 22H24',
  'b':'M0 0V44H24V22H0', 'c':'M24 22H0V44H24', 'd':'M24 0V44H0V22H24',
}

function drawRegisters(ctx, rows) {
  ctx.clearRect(0,0,1024,448)
  rows.forEach((text,row) => {
    ctx.save()
    ctx.translate(148, 64+130*row)
    ctx.transform(1.49,0,-.22,1.49,0,0)
    ctx.lineCap = ctx.lineJoin = 'round'
    ctx.shadowColor = '#00dfff'
    ctx.strokeStyle = '#a4fff9'
    let n = 0
    for (const char of text.toLowerCase().slice(0,19)) {
      if (paths[char]) {
        const stroke = new Path2D(paths[char])
        ctx.shadowBlur = 23
        ctx.lineWidth = 5.3
        ctx.stroke(stroke)
        ctx.shadowBlur = 6
        ctx.lineWidth = 3
        ctx.stroke(stroke)
      }
      if (/[0-9a-d]/.test(char)) n++
      ctx.translate(char === '.' ? 10 : char === ' ' ? 11 : n === 4 || n === 7 ? 47 : 35,0)
    }
    ctx.restore()
  })
}

// Cache the last scan independently of the firmware. The controller can
// clear its registers immediately while the glass still holds an image.
function crtDisplay(map) {
  const ctx = map.image.getContext('2d')
  const glass = ctx.createLinearGradient(10,0,1014,448)
  glass.addColorStop(0,'#121b18')
  glass.addColorStop(.68,'#061313')
  glass.addColorStop(1,'#081818')
  const scan = document.createElement('canvas')
  scan.width = 1024
  scan.height = 448
  const halo = document.createElement('canvas')
  halo.width = 512
  halo.height = 224
  const blur = halo.getContext('2d')
  const smooth = THREE.MathUtils.smoothstep
  let powered = true, time = 0, duration = 0
  let needsHalo = false
  let focus = 1, glow = 0, initialFocus, initialGlow

  function paint() {
    ctx.fillStyle = glass
    ctx.fillRect(0,0,1024,448)
    if (glow > 0) {
      // Ordinary register changes at steady brightness skip this pass.
      if (needsHalo) {
        blur.clearRect(0,0,512,224)
        blur.filter = 'blur(2.4px)'
        blur.drawImage(scan,0,0,512,224)
        needsHalo = false
      }
      ctx.globalAlpha = glow
      ctx.drawImage(halo,0,0,1024,448)
    }
    if (focus > 0) {
      ctx.globalAlpha = focus
      ctx.drawImage(scan,0,0)
    }
    ctx.globalAlpha = 1
    map.needsUpdate = true
  }

  function write(rows) {
    if (!powered) return
    drawRegisters(scan.getContext('2d'),rows)
    needsHalo = true
    paint()
  }

  function power(on,rows,instant=false) {
    if (powered === on && !instant) return
    powered = on
    time = 0
    initialFocus = focus
    initialGlow = glow
    duration = instant ? 0 : on ? 1.8 : 1.15
    if (!duration) {
      focus = on ? 1 : 0
      glow = 0
    }
    if (on) write(rows)
    else if (!duration) paint()
  }

  function update(seconds) {
    if (!duration) return false
    time += seconds
    const t = Math.min(1,time/duration)
    if (powered) {
      // First a soft blue-green image, then a bright, focused trace.
      const emission = smooth(t,.15,.64)
      focus = initialFocus+(1-initialFocus)*smooth(t,.31,.91)
      glow = (initialGlow+(.94-initialGlow)*emission)*(1-smooth(t,.65,1))
    } else {
      // The beam cuts off faster than the surrounding phosphor decays.
      const tail = Math.exp(-2.65*t)*(1-smooth(t,.72,1))
      focus = initialFocus*Math.exp(-5.8*t)*(1-smooth(t,.72,1))
      glow = (initialGlow+(1-initialGlow)*initialFocus*.85*(1-Math.exp(-14*t)))*tail
    }
    if (t === 1) duration = 0
    paint()
    return duration > 0
  }
  return {write,power,update}
}

// A tapered, round-cornered section of the moulded display recess.
// Top and bottom have independent depths so the sill flares towards the keys.
function surroundRing(upperWidth,lowerWidth,top,bottom,zt,zb,r) {
  const ring = []
  for (let i = 0; i < 4; i++) {
    for (let j = 0; j <= 10; j++) {
      const a = (i+j/10)*Math.PI/2
      const y = (i < 2 ? top-r : bottom+r) + r*Math.sin(a)
      const f = (y-bottom)/(top-bottom)
      const w = lowerWidth + (upperWidth-lowerWidth)*f
      const x = (i === 0 || i === 3 ? 1 : -1)*(w-r) + r*Math.cos(a)
      ring.push([x,y,zb+(zt-zb)*f])
    }
  }
  return [...ring,ring[0]]
}

export function addDisplay(model, lid) {
  const black = material(0x090a0c, .75)
  const bezel = material(0x101114, .53,.3)
  const hood = group(lid,'Display hood',0,4,-13)
  // Keep the front at Z=21. The casting already closes the back at Z=15,
  // so recess this plate's rear face to Z=17 to leave a single visible skin.
  box(hood,black,350,94,4,0,145,32,2)
  box(hood,black,331,14,16,0,189,46,2)
  // A dark baffle behind the ribs shields the CRT from overhead light.
  box(hood,black,328,11,2,0,192,56,.5)
  for (let x = -144; x <= 144; x += 36) {
    box(hood,bezel,3.5,11,24,x,191,54,.75)
  }
  // Roll over the outer rim and turn in to the flat land around the CRT.
  const lip = [
    [174,181.5,189,101,42,76,12],
    [174,181.5,189,101,61,96,12],
    [173,181,188,102,64,98,11],
    [171,180,186,103,65,99,10],
    [169,178,184,104,64,99,9],
    [168,177,183,105,62,98,9],
    [157,161,180,111,48,76,6],
    [155,159,179,112,46,74,5],
    [153,157,177,114,45,72,4],
    [152,156,176,115,44,71,4],
    [151,155,175,116,42.5,66.5,4]
  ]
  loft(hood,bezel,lip.map(r => surroundRing(...r)))
  const panel = group(hood,'CRT surround',0,147,47.6)
  panel.rotation.x = -Math.atan(.4)
  plate(panel,black,323,73,5,8,0,-2,1,1)
  const window = [[-28,-2,169,52,3]]
  const surround = plate(panel,material(0x111217,.65,.18),319,71,5,7,0,-2,4,1,window)
  finish(surround,319,71,window)
  plate(panel,black,169,52,1.5,3,-28,-4,4.6)
  const map = texture(1024,448, () => {})
  const phosphor = new THREE.MeshBasicMaterial({map})
  const screen = mesh(panel,new THREE.PlaneGeometry(118,48),phosphor,-53,-4,5.48)
  screen.name = 'Phosphor'
  screen.castShadow = screen.receiveShadow = false
  const glass = new THREE.MeshPhysicalMaterial({
    color: 0x14302c, roughness: .15, transparent: true, opacity: .14, depthWrite: false
  })
  plate(panel,glass,121,50,1,2,-53,-4,6.15).castShadow = false
  for (const [i,word] of ['temporary','accumulator','keyboard'].entries()) {
    const style = {font:'italic 57px Arial, sans-serif'}
    label(panel,'zyx'[i],6,9,17,10-i*14,5.5,'#ebb469',style)
    label(panel,word,32,7,36.5,10-i*14,5.5,'#ebb469',style)
  }
  addShelf(model, hood, bezel, black)
  return crtDisplay(map)
}

function addShelf(model, hood, bezel, black) {
  const shelf = group(hood,'Card reader',0,108.6,86)
  shelf.rotation.x = -Math.atan(4)
  // The short return rolls over the back of the keyboard insert.
  box(shelf,bezel,363,9,4,0,-14,-1.6,1.4)
  plate(shelf,bezel,342,26,8,5,0,0,-3,.8)
  plate(shelf,black,105,13,1.5,2,110,0,1.3)
  box(shelf,material(0x504e49),59,6,1,110,0,2)
  box(shelf,material(0x070708),58,2.3,1,110,-.4,2.25)
  box(shelf,material(0x96948b,.32,.53),60,.7,1.2,110,-2,2.3)
  const tan = material(0x998970,.37)
  for (const [id,x] of [['RECORD',68],['ENTER',152]]) {
    const button = group(shelf,id,x,0,2)
    box(button,tan,16.5,9,5,0,0,1,1)
    label(button,id,14,3.8,0,0,3.65,'#fff6e2')
    model.register(button,id,'button',id,2.1)
  }

  const badge = group(shelf,'Hewlett-Packard',-133,0,1.2)
  const silver = material(0xb5b6b0,.33,.56)
  box(badge,silver,61,9,.6,0,0,0,.25)
  box(badge,black,60,8,.3,0,0,.32)
  box(badge,material(0x246089),7.6,7.6,.3,-26,0,.46)
  label(badge,'hp',7,7,-26,0,.75,'white',{font:'bold italic 66px serif'})
  label(badge,'HEWLETT • PACKARD',38,3.8,-2,1.55,.56,'white')
  label(badge,'9100B    CALCULATOR',38,3.4,-2,-1.75,.56,'white')
}
