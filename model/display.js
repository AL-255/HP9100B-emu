import * as THREE from 'three'
import { visorRise } from './case.js'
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
    // Subdivide the top span between the two corner arcs. The rim
    // follows the casting while the window and reader shelf stay flat.
    if (i===0) for (let j=1;j<32;j++) {
      const u=1-j/16
      ring.push([(upperWidth-r)*u,top+visorRise(u),zt])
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
  const bezel = material(0x14171c,.43,.12)
  const hood = group(lid,'Display hood')
  // All dimensions are in lid coordinates. The front lip follows the
  // aluminium reveal from the eyebrow down to the keyboard return.
  box(hood,black,334,85,4,0,149,32.32,2).rotation.x = -Math.atan(.32)
  box(hood,black,319,11,4,0,194,36,1)
  const ribs = group(hood,'Visor ribs')
  const rib = bezel.clone()
  for (let x = -144; x <= 144; x += 36) {
    const vane = box(ribs,rib,2.7,11.5,22,x,195.5+visorRise(x/159),48.8,.42)
    // Follow the sloping underside of the roof without lifting the
    // lower edge of the vane off the straight bezel.
    const p = vane.geometry.attributes.position
    for (let i=0;i<p.count;i++) {
      if (p.getY(i)>0) p.setY(i,p.getY(i)+.115*p.getZ(i))
    }
    vane.geometry.computeVertexNormals()
  }
  // Thin rolled rim, drafted sides and a sloping shelf, all continuous.
  // The lower facet of the recess also carries the reader controls.
  const lip = [
    [170,178.5,190,108,37,59,9],
    [170,178.5,190,108,60.4,81,9],
    [169.8,178.3,189.8,108.2,61.3,81.9,8.8],
    [169.4,177.9,189.4,108.6,61.7,82.3,8.4],
    [168.1,176.6,188.1,109.9,62,82,7.1],
    [167.4,175.9,187.4,110.6,61.8,81.4,6.4],
    [166.9,175.4,186.9,111.1,60.7,80.2,5.9],
    [160,164,184,116.2,36.5,59.8,5],
    [158,162,183.5,117,34.5,58,4.5],
    [157,161,182.2,118,33.1,56.6,4],
    [156,160,181,119,31.4,56.2,4]
  ]
  loft(hood,bezel,lip.map(row => surroundRing(...row))).name = 'Moulded display bezel'
  const panel = group(hood,'CRT surround',0,153,36.7)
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
  const shelf = group(hood,'Card reader',0,113.65,70)
  shelf.rotation.x = -Math.atan(4)
  // The shelf ends behind the keyboard, leaving the toggles clear.
  box(shelf,bezel,355,8,2.2,0,-11.65,-3.4,.8)
  plate(shelf,black,105,13,1.4,2,110,0,.12)
  box(shelf,material(0x504e49),59,6,.9,110,0,.76)
  box(shelf,material(0x070708),58,2.3,.7,110,-.4,1.06)
  box(shelf,material(0x96948b,.32,.53),60,.7,.65,110,-2,1.17)
  const tan = material(0x998970,.37)
  for (const [id,x] of [['RECORD',68],['ENTER',152]]) {
    const button = group(shelf,id,x,0,1.5)
    box(button,tan,16.5,9,5,0,0,1,1)
    label(button,id,14,3.8,0,0,3.65,'#fff6e2')
    model.register(button,id,'button',id,2.1)
  }

  const badge = group(shelf,'Hewlett-Packard',-133,0,.24)
  const silver = material(0xb5b6b0,.33,.56)
  box(badge,silver,61,9,.6,0,0,0,.25)
  box(badge,black,60,8,.3,0,0,.32)
  box(badge,material(0x246089),7.6,7.6,.3,-26,0,.46)
  label(badge,'hp',7,7,-26,0,.75,'white',{font:'bold italic 66px serif'})
  label(badge,'HEWLETT • PACKARD',38,3.4,-2,1.6,.58,'white')
  label(badge,'9100B    CALCULATOR',38,3,-2,-1.75,.58,'white')
}
