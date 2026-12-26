// Exercise the installed geometry, including the lazily loaded interior.
// Three needs a canvas to build the materials but no GPU to cast rays.
import assert from 'node:assert/strict'
import { Box3, Raycaster, Vector3 } from 'three'
import { HP9100B } from './machine.js'

const pixels = (w,h) => ({width:w,height:h,data:new Uint8ClampedArray(Math.floor(w)*Math.floor(h)*4)})
const ctx = new Proxy({
  createImageData:pixels, getImageData:(x,y,w,h)=>pixels(w,h),
  createLinearGradient:()=>({addColorStop(){}}),
  createRadialGradient:()=>({addColorStop(){}})
}, {get:(o,k)=>o[k] ?? (()=>{})})
globalThis.document = {createElement:()=>({getContext:()=>ctx})}
globalThis.Path2D = class { moveTo(){} lineTo(){} closePath(){} }

const model = new HP9100B()
await model.setLidOpen(true)
model.scale.setScalar(1) // Measure the fabrication coordinates in mm.
model.updateMatrixWorld(true)
// Dimensions of the developed outlines, including connector tongues.
// Allow for small bevels and clipped corners on the finished laminates.
const sizes = {
  B1:[253,119], B2:[252,117], B3:[252,114], B4:[252,114], B5:[252,117],
  B6:[356,266], B8:[262,77], B9:[262,74], B11:[164,240], B12:[348,114],
  B13:[91,220], B14:[91,220], A15:[90,49], A16:[90,49], A20A2:[85,76],
  A21:[48,81], A40:[222,68], Core:[57,98], Bridge:[31,82]
}
const boards = new Map(model.interior.cards)
model.traverse(p=>{
  const id = p.name.split(' ')[0]
  if (p.isGroup && !boards.has(id) && Object.hasOwn(sizes,id)) boards.set(id,p)
})
assert.equal(boards.size,Object.keys(sizes).length)
const probes = []
const ray = new Raycaster()
const wedges = new Set()
for (const [name,board] of boards) {
  const laminate = board.children.find(m=>!m.isInstancedMesh && m.material?.map &&
    ['BoxGeometry','ExtrudeGeometry'].includes(m.geometry.type))
  assert.ok(laminate,name+' missing laminate')
  const scale = laminate.getWorldScale(new Vector3())
  assert.ok(scale.distanceTo(new Vector3(1,1,1))<1e-6,name+' has been rescaled')
  const size = new Box3().setFromBufferAttribute(laminate.geometry.attributes.position)
    .getSize(new Vector3())
  const [width,height] = sizes[name]
  assert.ok(Math.abs(size.x-width)<.8 && Math.abs((name==='B6'?size.z:size.y)-height)<.8,
    name+' outline')

  if (!/^B[1-5]$/.test(name)) continue
  // Measure insertion below each green socket lip and check that the
  // tongue stops just short of the recessed floor.
  const bottom = new Box3().setFromObject(laminate).min.y
  for (const z of [-156,-19]) {
    ray.ray.origin.set(board.position.x,50,z)
    ray.ray.direction.set(0,-1,0)
    const [floor] = ray.intersectObject(boards.get('B6'))
    ray.ray.origin.x += 4.03
    const [lip] = ray.intersectObject(boards.get('B6'))
    const gap = bottom-floor.point.y
    assert.ok(gap>0 && gap<.4 && lip.point.y-bottom>6,name+' socket seating')
  }
  for (const [end,x,y] of [['Rear',2,72],['Front',250,79]]) {
    const lever = board.getObjectByName(end+' ejector')
    assert.deepEqual(lever.position.toArray(),[x,y,0],name+' '+end+' pivot')
    const blade = lever.children[0]
    wedges.add(blade.geometry)
    const pivot = lever.getWorldPosition(new Vector3())
    const box = new Box3().setFromObject(blade,true)
    assert.ok(box.max.y-pivot.y>19 && pivot.y-box.min.y<3,name+' '+end+' lever folded up')
    probes.push({name,x:box.getCenter(new Vector3()).x,y:box.max.y,z:pivot.z})
  }

  // Project the top edge onto the vertical plane through each socket.
  const vertices = laminate.geometry.attributes.position
  const heights = new Map()
  for (let i=0;i<vertices.count;i++) {
    const p = new Vector3().fromBufferAttribute(vertices,i).applyMatrix4(laminate.matrixWorld)
    const z = Math.round(p.z)
    if (p.y > (heights.get(z) ?? 0)) heights.set(z,p.y)
  }
  for (const [z,y] of heights) probes.push({name,x:board.position.x,y,z})
}
assert.equal(wedges.size,1,'All ten ejectors share one wedge')
assert.equal(new Set(probes.map(p=>p.name)).size,5)
const bridge = new Box3().setFromObject(boards.get('Bridge'))
assert.ok(bridge.max.y>158 && bridge.min.y<152)
for (const x of [16,30,44]) for (const z of [-108,-67,-28]) {
  probes.push({name:'Bridge',x,y:bridge.max.y,z})
}

// Both tiers must sit above the floor, inside an open tray. A solid
// casting could completely enclose the boards without touching a face.
for (const x of [-130,0,130]) for (const z of [-160,-65,30]) {
  ray.ray.origin.set(x,60,z)
  ray.ray.direction.set(0,-1,0)
  for (const part of ['Lower casting','Chassis tray']) {
    const hits = ray.intersectObject(model.getObjectByName(part))
    assert.ok(hits.length && hits[0].point.y<=7.01,part+' covers the ROM stack')
  }
}

// The arched seam at the back of the CRT recess must stay below the
// sloping roof across its entire width, including the high centre.
const casting = model.getObjectByName('Enamel casting')
const back = casting.getObjectByName('CRT recess back').geometry.attributes.position
const paint = casting.children.filter(part=>part.material?.name==='Painted cast aluminium')
ray.ray.direction.set(0,-1,0)
for (let i=0;i<back.count;i++) {
  ray.ray.origin.set(back.getX(i),230,back.getZ(i))
  const [roof] = ray.intersectObjects(paint)
  assert.ok(roof && roof.point.y-back.getY(i)>1,
    'CRT recess clearance at x='+back.getX(i)+', z='+back.getZ(i))
}

// The back edge of the shelf shield sweeps across the front rails in
// the first degree of travel. Probe both rails, including their returns.
for (const x of [-159,-120,13,65]) for (const z of [40,43,44,44.95]) {
  ray.ray.origin.set(x,120,z)
  const [rail] = ray.intersectObject(model.getObjectByName('Logic chassis'))
  if (rail?.point.y>90) probes.push({name:'Front rail',x,y:rail.point.y,z})
}

// Sample most densely near closing, when the clearances shrink.
for (const degrees of [0,.5,.75,1,2,5,10,15,25,45,65,86]) {
  model.hinge.rotation.x = -degrees*Math.PI/180
  model.updateMatrixWorld(true)
  for (const {name,x,y,z} of probes) {
    ray.ray.origin.set(x,38,z)
    ray.ray.direction.set(0,1,0)
    ray.far = y-38
    assert.equal(ray.intersectObject(model.lid).length,0,
      name+' touches the lid at '+degrees+' degrees, z='+z)
  }

  // Shoot from both sides through the rolled rear edge. The strips
  // between vents must still be solid in both the closed and open poses.
  if (degrees!==0 && degrees!==86) continue
  for (const sign of [-1,1]) {
    ray.ray.direction.set(0,4.5*sign,-3*sign).transformDirection(model.lid.matrixWorld)
    ray.far = 26
    for (const x of [-150,-60,60,150,-105,0,105]) {
      ray.ray.origin.set(x,144,-217).applyMatrix4(model.lid.matrixWorld)
        .addScaledVector(ray.ray.direction,-13)
      const solid = [0,105].includes(Math.abs(x))
      assert.equal(ray.intersectObject(model.lid).length>0,solid,'Rear casting at x='+x)
    }
  }
}
console.log('Verified 19 board assemblies, ten folded ejectors, CRT clearance, lid travel and four open vents.')
