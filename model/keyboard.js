import * as THREE from 'three'
import { banks } from './layout.js'
import { addSelector } from './selector.js'
import { box, cylinder, finish, group, label, material, mesh, plate, texture } from './parts.js'

// The skirt fits the square switch opening. The sides taper up to a
// small polished edge around a rounded, spherically dished key top.
function keyShape() {
  const pos = [], uv = [], color = [], faces = []
  // Half width, superellipse exponent, height on the axis, ambient shading.
  // Closely spaced rings confine the highlight to the moulded edge.
  const rings = [
    [9.46,7.2,-3,.12],[9.46,7.2,.3,.33],[9.28,6.2,2.6,.58],
    [8.97,5.35,4.7,.76],[8.55,4.47,6.7,.88],[8.05,3.7,8.6,.95],
    [7.56,3.1,10.2,.99],[7.32,2.89,10.92,1],[7.28,2.86,11.02,1],
    [7.22,2.84,11.09,1],[7.14,2.83,11.12,1],[7.06,2.82,11.115,1]
  ]
  const count = 64
  const radius = 26
  const dish = r => 10.14+radius-Math.sqrt(radius*radius-r*r)
  for (const r of [6.95,6.65,5.45,4.1,2.75,1.4,.3]) {
    rings.push([r,2+.81*r/6.95,dish(r),1])
  }
  for (const [s,exponent,h,shade] of rings) {
    const start = pos.length/3
    // Neighbouring keys occlude the skirts but leave the legends exposed.
    const light = shade**1.8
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

// The six register keys use slanted, square-cornered lowercase strokes.
// The short a, c and e are centred on the dish like the taller b, d and f.
const registerLetters = {
  a: 'M-20 -27H20V27H-20V0H20',
  b: 'M-20 -44V44H20V-9H-20',
  c: 'M20 -27H-20V27H20',
  d: 'M20 -44V44H-20V-9H20',
  e: 'M20 27H-20V-27H20V0H-20',
  f: 'M20 -44H-8V44M-26 -8H11'
}

function plastic(id, text, type) {
  const colors = { tan: '#998970', dark: '#504b40', ivory: '#f3e8c8' }
  const mat = material(0xffffff, .34)
  mat.vertexColors = true
  mat.map = texture(256,256, ctx => {
    ctx.fillStyle = colors[type]
    ctx.fillRect(0,0,256,256)
    ctx.fillStyle = type === 'ivory' ? '#28231b' : '#fffbea'
    if (Object.hasOwn(registerLetters,id)) {
      ctx.setTransform(1,0,-.26,1,128,128)
      ctx.strokeStyle = ctx.fillStyle
      ctx.lineWidth = 7
      ctx.lineCap = 'square'
      ctx.stroke(new Path2D(registerLetters[id]))
      return
    }
    ctx.textAlign = 'center'
    ctx.textBaseline = 'middle'
    const lines = text.split('\n')
    lines.forEach((line,i) => {
      const large = lines.length === 1 && line.length === 1
      const italic = /[a-zπ]/.test(line)
      const size = large ? 119 : line === '▼' ? 43 : line.length === 1 ? 78 : italic ? 68 : 50
      ctx.font = (italic ? 'italic ' : '') + (large ? '' : 'bold ') + size+'px Arial, sans-serif'
      ctx.fillText(line,128,lines.length === 1 ? 136 : 99+i*68,207)
    })
    if (id === 'PRINT' || id === 'SUBRTN') ctx.fillRect(33,126,190,4)
    if (id === 'SQRT') ctx.fillRect(131,96,43,5)
  })
  return mat
}

const toggles = [
  ['angle',-141,'DEGREES','RADIANS'],
  ['format',-61,'FLOATING','FIXED POINT'],
  ['power',46,'OFF','POWER ON'],
  ['mode',126,'PROGRAM','RUN']
]
const centers = [-141,-57,36,130]
const pitch = 20.5
export const wheelRadius = 22
export const digitAngle = Math.PI/5

export function addKeyboard(model) {
  const deck = group(model, 'Keyboard', 0, 91, 148)
  deck.rotation.x = -Math.atan(4)
  const cutouts = banks.map((bank,i) => [centers[i],-8,bank[0].length*pitch+1,101,2])
  cutouts.push([169,-1,10.6,32,1])
  for (const [,x] of toggles) cutouts.push([x,53,13,8,.8])
  const dark = material(0x191713)
  plate(deck,dark,365,127,1.3,7,0,0,.33,.25,[[169,-1,11,36,1]])
  // A straight rear return closes the gap under the reader shelf and
  // stays on the keyboard cassette as the display swings away.
  box(deck,dark,365.4,1.2,7,0,62,-.45,.35).rotation.x = Math.atan(4)
  const face = plate(deck,material(0x585753,.55,.12),364,126,1.5,6.5,0,0,1.6,.35,cutouts)

  finish(face,364,126,cutouts)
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

  const taupe = material(0x888170,.43,.12)
  const legend = '#fff5dc'
  for (const [id,x,left,right] of toggles) {
    label(deck,left,28,4.3,x-21,53,2.42,legend)
    label(deck,right,30,4.3,x+22,53,2.42,legend)
    const pivot = group(deck, id, x,53,1)
    // Local Y runs along the axle. The paddle leaves the curved wall radially.
    cylinder(pivot,taupe,5.9,7.4,0,0,0).name = 'Barrel'
    box(pivot,taupe,3,6.9,7.7,0,0,9,.45).name = 'Paddle'
    model.register(pivot,id,'switch',left+' / '+right)
  }
  label(deck,'DECIMAL',20,4,169,30,2.42,legend)
  label(deck,'DIGITS',18,4,169,25,2.42,legend)
  const wheel = group(deck,'Decimal digits',169,-1,-13.5)
  cylinder(wheel,taupe,wheelRadius,9.5,0,0,0,80).rotation.z = Math.PI/2
  for (let i = 0; i < 10; i++) {
    const mark = label(wheel,String(i),5.2,6,-1.6,0,0,legend)
    mark.rotation.x = i*digitAngle
    mark.translateZ(wheelRadius+.1)
  }
  // One draw for the fine knurl along the switch side of the drum.
  const grip = new THREE.InstancedMesh(new THREE.BoxGeometry(3.4,.63,.56),taupe,100)
  for (let i = 0; i < grip.count; i++) {
    const pose = new THREE.Matrix4().makeRotationX(i*2*Math.PI/grip.count)
    grip.setMatrixAt(i,pose.multiply(new THREE.Matrix4().makeTranslation(3,0,wheelRadius)))
  }
  grip.castShadow = grip.receiveShadow = true
  wheel.add(grip)
  addSelector(deck,wheel)
  model.register(wheel,'digits','wheel','DECIMAL DIGITS')
}
