import * as THREE from 'three'
import { banks } from './layout.js'
import { box, cylinder, finish, group, label, material, mesh, plate, texture } from './parts.js'

// Successive cross sections from skirt to dished finger surface. The legend
// projects along the stem axis so it stays on the curved part when pressed.
function keyShape() {
  const pos = [], uv = [], color = [], faces = []
  const rings = [ // half width, corner radius, height, ambient shading
    [9.75,2,-3,.12], [9.75,2,1,.38], [9.4,2.4,5,.81],
    [8.8,3.1,9.7,.98], [8.55,3.25,10.45,1], [8.1,3.4,10.93,1],
    [7.5,3.4,11.07,1], [6.4,3,10.95,1], [4,2,10.6,1], [1,.8,10.5,1]
  ]
  const count = 28
  for (const [s,r,h,shade] of rings) {
    const start = pos.length/3
    for (let i = 0; i < count; i++) {
      const corner = Math.floor(i/7)
      const angle = (corner + i%7/6)*Math.PI/2
      const x = (corner === 0 || corner === 3 ? s-r : r-s) + r*Math.cos(angle)
      const y = (corner < 2 ? s-r : r-s) + r*Math.sin(angle)
      const j = start+i, k = start+(i+1)%count
      pos.push(x, y*.97, h)
      uv.push(.5+x/16, .5+y/16)
      color.push(shade,shade,shade)
      if (start) faces.push(j-count,k-count,k, j-count,k,j)
    }
  }
  const end = pos.length/3-count
  for (let i = 1; i < count-1; i++) {
    faces.push(end, end+i, end+i+1, 0, i+1, i)
  }
  const shape = new THREE.BufferGeometry()
  shape.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
  shape.setAttribute('color', new THREE.Float32BufferAttribute(color, 3))
  shape.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2))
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

export function addKeyboard(model) {
  const deck = group(model, 'Keyboard', 0, 91, 148)
  deck.rotation.x = -Math.atan(4)
  const cutouts = banks.map((bank,i) => [centers[i],-8,bank[0].length*pitch+1,101,2])
  cutouts.push([169,-1,10.6,32,1])
  for (const [,x] of toggles) cutouts.push([x,53,13,8,.8])
  const dark = material(0x191713)
  plate(deck,dark,365,127,1.3,7,0,0,.33)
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
  cylinder(wheel,taupe,22,9.5,0,0,0,80).rotation.z = Math.PI/2
  for (let i = 0; i < 10; i++) {
    const mark = label(wheel,String(i),5.2,6,-1.6,0,0,legend)
    mark.rotation.x = i*Math.PI/5
    mark.translateZ(22.1)
  }
  for (let i = 0; i < 80; i++) {
    const ridge = box(wheel,taupe,3.4,.75,.6,3,0,0)
    ridge.rotation.x = i*Math.PI/40
    ridge.translateZ(22)
  }
  model.register(wheel,'digits','wheel','DECIMAL DIGITS')
}
