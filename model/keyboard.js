import * as THREE from 'three'
import { banks } from './layout.js'
import { keyLegend } from './key-legend.js'
import { addSelector } from './selector.js'
import { box, cylinder, finish, grainNormal, group, label, material, mesh, plate, texture } from './parts.js'

// The skirt fits the square switch opening. The sides taper up to a
// small polished edge around a rounded, spherically dished key top.
function keyShape() {
  const pos = [], uv = [], color = [], faces = []
  // Half width, superellipse exponent, height on the axis, ambient shading.
  // The usable dish is about two thirds of the 20.5 mm key pitch.
  // Closely spaced rings confine the highlight to the moulded edge.
  const rings = [
    [9.22,8,-3,.12],[9.22,8,.3,.34],[8.95,6.8,2.6,.6],
    [8.54,5.7,4.7,.78],[8.05,4.7,6.7,.9],[7.55,3.9,8.6,.96],
    [7.09,3.35,10.2,.99],[6.91,3.17,10.84,1],[6.84,3.13,10.97,1],
    [6.76,3.1,11.03,1],[6.68,3.08,11.04,1],[6.6,3.06,11.02,1]
  ]
  const count = 64
  const radius = 25
  const dish = r => 10.14+radius-Math.sqrt(radius*radius-r*r)
  for (const r of [6.48,6.15,5.1,4,2.75,1.4,.3]) {
    rings.push([r,2+1.04*r/6.48,dish(r),1])
  }
  for (const [s,exponent,h,shade] of rings) {
    const start = pos.length/3
    // Neighbouring keys occlude the skirts but leave the legends exposed.
    const light = shade**1.4
    for (let i = 0; i < count; i++) {
      const angle = i*Math.PI*2/count
      const a = Math.cos(angle), b = Math.sin(angle)
      const r = s/(Math.abs(a)**exponent+Math.abs(b)**exponent)**(1/exponent)
      const x = r*a, y = r*b
      // A spherical well rises a little further at its four corners.
      const crown = THREE.MathUtils.smoothstep(h,5,10)*(dish(r)-dish(s))
      pos.push(x,y*.97,h+crown)
      uv.push(.5+x/15.4,.5+y/15.4)
      color.push(light,light,light)
      if (start) {
        const j = start+i, k = start+(i+1)%count
        faces.push(j-count,k-count,k, j-count,k,j)
      }
    }
  }
  const end = pos.length/3-count
  for (let i = 1; i < count-1; i++) {
    faces.push(end,end+i,end+i+1,0,i+1,i)
  }
  const shape = new THREE.BufferGeometry()
  shape.setAttribute('position', new THREE.Float32BufferAttribute(pos,3))
  shape.setAttribute('color', new THREE.Float32BufferAttribute(color,3))
  shape.setAttribute('uv', new THREE.Float32BufferAttribute(uv,2))
  shape.setIndex(faces)
  shape.computeVertexNormals()
  return shape
}

function plastic(id, text, type) {
  const colors = { tan: '#9b8877', dark: '#504942', ivory: '#f6edd8' }
  const mat = material(0xffffff, .28)
  mat.vertexColors = true
  mat.map = texture(256,256, ctx => {
    ctx.fillStyle = colors[type]
    ctx.fillRect(0,0,256,256)
    ctx.fillStyle = type === 'ivory' ? '#2e251f' : '#fffefa'
    keyLegend(ctx,id,text)
  })
  return mat
}

const toggles = [
  ['angle',-141,'DEGREES','RADIANS',-21,21],
  ['format',-61,'FLOATING','FIXED POINT',-22,24],
  ['power',46,'OFF','POWER ON',-16,21],
  ['mode',126,'PROGRAM','RUN',-21,16]
]
const slots = toggles.map(([,x]) => [x,53,13.4,8.3,.45])
const centers = [-141,-57,36,130]
const pitch = 20.5
export const wheelRadius = 22
export const digitAngle = Math.PI/5

export function addKeyboard(model) {
  const deck = group(model, 'Keyboard', 0, 91, 148)
  deck.rotation.x = -Math.atan(4)
  const cutouts = banks.map((bank,i) => [centers[i],-8,bank[0].length*pitch+1,101,2])
  cutouts.push([169,-1,10.6,32,1])
  cutouts.push(...slots)
  const dark = material(0x0b0a0a,.81)
  plate(deck,dark,365,127,1.3,7,0,0,.33,.25,[[169,-1,11,36,1]])
  // A straight rear return closes the gap under the reader shelf and
  // stays on the keyboard cassette as the display swings away.
  box(deck,dark,365.4,1.2,7,0,62,-.45,.35).rotation.x = Math.atan(4)
  const panel = material(0x55555a,.72)
  const face = plate(deck,panel,364,126,1.5,6.5,0,0,1.6,.35,cutouts)
  face.name = 'Matt keyboard panel'
  finish(face,364,126,cutouts)
  panel.normalMap = grainNormal(256,.14)
  panel.normalMap.repeat.set(364/40,126/40)
  const shape = keyShape()
  banks.forEach((bank,b) => {
    bank.forEach((row,r) => {
      row.forEach(([id,text,type],c) => {
        const x = centers[b]+pitch*(c-(row.length-1)/2)
        const cap = mesh(deck,shape,plastic(id,text,type),x,32-20*r,2.3)
        model.register(cap, id, 'button', text)
      })
    })
  })

  // The glossy strip stands just proud of the 2.35 mm deck surface.
  const stripX = -6.5
  const apertures = slots.map(([x,y,...size]) => [x-stripX,y-53,...size])
  const strip = plate(deck,material(0x343337,.13),333,9.8,.55,.65,stripX,53,2.59,.16,apertures)
  strip.name = 'Glossy switch strip'
  // A shallow crown in the polished face sweeps the reflected light
  // across the strip without bending the switch apertures or lettering.
  const {position,normal} = strip.geometry.attributes
  for (let i = 0; i < normal.count; i++) {
    if (normal.getZ(i) < .999) continue
    const slope = position.getY(i)/80
    const scale = 1/Math.hypot(1,slope)
    normal.setXYZ(i,0,slope*scale,scale)
  }
  const taupe = material(0x90887e,.31)
  const legend = '#fffdf6'
  for (const [id,x,left,right,dx1,dx2] of toggles) {
    label(deck,left,24,4.9,x+dx1,53,2.93,legend)
    label(deck,right,28,4.9,x+dx2,53,2.93,legend)
    const pivot = group(deck, id, x,53,1)
    // Local Y runs along the axle. The paddle leaves the curved wall radially.
    cylinder(pivot,taupe,5.9,7.65,0,0,0).name = 'Barrel'
    box(pivot,taupe,3.5,7.4,7.7,0,0,9,.35).name = 'Paddle'
    model.register(pivot,id,'switch',left+' / '+right)
  }
  label(deck,'DECIMAL',20,4,169,30,2.42,legend)
  label(deck,'DIGITS',18,4,169,25,2.42,legend)
  const wheel = group(deck,'Decimal digits',169,-1,-13.5)
  cylinder(wheel,taupe,wheelRadius,9.5,0,0,0,80).rotation.z = Math.PI/2
  for (let i = 0; i < 10; i++) {
    const mark = label(wheel,String(i),5.2,6.6,-1.6,0,0,legend,{font:'58px Arial, sans-serif'})
    mark.rotation.x = i*digitAngle
    mark.translateZ(wheelRadius+.1)
  }
  // One draw for the fine knurl along the switch side of the drum.
  const grip = new THREE.InstancedMesh(new THREE.BoxGeometry(3.4,.43,.56),taupe,160)
  for (let i = 0; i < grip.count; i++) {
    const pose = new THREE.Matrix4().makeRotationX(i*2*Math.PI/grip.count)
    grip.setMatrixAt(i,pose.multiply(new THREE.Matrix4().makeTranslation(3,0,wheelRadius)))
  }
  grip.castShadow = grip.receiveShadow = true
  wheel.add(grip)
  addSelector(deck,wheel)
  model.register(wheel,'digits','wheel','DECIMAL DIGITS')
}
