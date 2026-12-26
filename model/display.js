import * as THREE from 'three'
import { crtDisplay } from './crt.js'
import { box, finish, group, label, loft, material, mesh, plate, texture } from './parts.js'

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

// The error lamp shines through a rectangular mask under the smoked
// panel. Keep the unlit face continuous and confine the glow to the mask.
function errorLens(width,height,x,y) {
  const map = texture(256,192,ctx => {
    ctx.fillStyle = '#000'
    ctx.fillRect(0,0,256,192)
    // Eight texels/mm. A 1.5 mm luminous stroke surrounds a dark centre.
    ctx.beginPath()
    ctx.roundRect(86,80,84,32,5)
    ctx.lineWidth = 12
    ctx.strokeStyle = ctx.shadowColor = '#ff6000'
    ctx.shadowBlur = 29
    ctx.stroke()
    ctx.shadowBlur = 9
    ctx.strokeStyle = '#ff9427'
    ctx.stroke()
    ctx.shadowBlur = 0
    ctx.lineWidth = 7
    ctx.strokeStyle = '#ffda62'
    ctx.stroke()
  })
  // Reuse the surround's UVs. Clamp the small black-bordered texture
  // around the lamp instead of allocating another full-panel image.
  map.repeat.set(width/32,height/24)
  map.offset.set(.5-(width/2+x)/32,.5-(height/2+y)/24)
  return map
}

export function addDisplay(model, lid) {
  const black = material(0x090a0c, .75)
  const bezel = material(0x101114, .53,.3)
  const hood = group(lid,'Display hood',0,4,-13)
  // Sloping backing plate on the inner face of the visor. The ribs
  // extend forward under the rolled edge, ahead of the main glass.
  box(hood,black,334,88,4,0,145,45.32,2).rotation.x = -Math.atan(.32)
  box(hood,black,316,12,21,0,187,47,2)
  // A dark baffle behind the ribs shields the CRT from overhead light.
  box(hood,black,316,10,2,0,189,61,.5)
  // Keep the thin ribs' depth settings independent of the bezel and shelf.
  const ribs = group(hood,'Visor ribs')
  const rib = bezel.clone()
  for (let x = -144; x <= 144; x += 36) {
    box(ribs,rib,3.5,10,24,x,190,59,.75)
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
  loft(hood,bezel,lip.map(([a,b,t,h,zt,zb,r]) =>
    surroundRing(a-2,b,t+1,h+4,zt+6,zb+4,r)))
  const panel = group(hood,'CRT surround',0,149,54.6)
  panel.rotation.x = -Math.atan(.4)
  plate(panel,black,323,73,5,8,0,-2,1,1)
  const window = [[-28,-2,169,52,3]]
  const surround = plate(panel,material(0x111217,.65,.18),319,71,5,7,0,-2,4,1,window)
  finish(surround,319,71,window)
  surround.name = 'Indicator panel'
  surround.material.emissiveMap = errorLens(319,71,-139,-2)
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
  return {crt:crtDisplay(map, model.settings), lamp:surround.material.emissive}
}

function addShelf(model, hood, bezel, black) {
  const shelf = group(hood,'Card reader',0,113.6,86)
  shelf.rotation.x = -Math.atan(4)
  // The short return rolls over the back of the keyboard insert.
  box(shelf,bezel,363,9,5,0,-14,-2.1,1.4)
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
  label(badge,'HEWLETT • PACKARD',38,3.4,-2,1.6,.58,'white')
  label(badge,'9100B    CALCULATOR',38,3,-2,-1.75,.58,'white')
}
