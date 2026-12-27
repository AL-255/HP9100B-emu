import * as THREE from 'three'
import { banks } from './layout.js'
import { addSelector } from './selector.js'
import { box, cylinder, finish, group, label, material, mesh, plate, texture } from './parts.js'

// The skirt fits the square switch opening. The shoulder rolls into a
// much rounder fingertip well with a narrow polished lip. Polar sampling
// keeps the edges continuous where the side changes into a corner.
function keyShape() {
  const pos = [], uv = [], color = [], faces = []
  // Half width, superellipse exponent, height at the axis, ambient shading.
  const rings = [
    [9.76,8,-3,.12],[9.76,8,.3,.32],[9.7,7.6,2.5,.57],
    [9.55,7,4.5,.75],[9.28,6.3,6.3,.86],[8.9,5.5,7.87,.93],
    [8.45,4.7,9.14,.97],[7.99,4.1,10.06,.99],[7.65,3.7,10.6,1],
    [7.45,3.45,10.87,1],[7.29,3.28,11.01,1],[7.14,3.18,11.09,1],
    [6.99,3.12,11.115,1],[6.82,3.08,11.1,1]
  ]
  const count = 64
  const dish = r => 10.39 + .0146*r*r
  // The shallow well needs fewer radial samples than the rolled lip.
  for (const r of [6.58,5.1,3.55,1.95,.38]) {
    rings.push([r,2+1.05*r/6.6,dish(r),1])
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
      const crown = Math.max(0,Math.min(1,(h-8)/2.3))*(dish(r)-dish(s))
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
  const colors = { tan: '#998970', dark: '#504b40', ivory: '#f3e8c8' }
  const mat = material(0xffffff, .27)
  mat.vertexColors = true
  mat.map = texture(256,256, ctx => {
    ctx.fillStyle = colors[type]
    ctx.fillRect(0,0,256,256)
    ctx.fillStyle = type === 'ivory' ? '#28231b' : '#fffbea'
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
