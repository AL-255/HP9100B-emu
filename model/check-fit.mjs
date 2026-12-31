// Exercise the installed geometry, including the lazily loaded interior.
// Three needs a canvas to build the materials but no GPU to cast rays.
import assert from 'node:assert/strict'
import { Box3, Raycaster, Vector3 } from 'three'
import { HP9100B } from './machine.js'

const pixels = (w,h) => ({width:w,height:h,data:new Uint8ClampedArray(Math.floor(w)*Math.floor(h)*4)})
const ctx = new Proxy({
  createImageData:pixels, getImageData:(x,y,w,h)=>pixels(w,h),
  measureText:()=>({width:48,actualBoundingBoxAscent:52}),
  createLinearGradient:()=>({addColorStop(){}}),
  createRadialGradient:()=>({addColorStop(){}})
}, {get:(o,k)=>o[k] ?? (()=>{})})
globalThis.document = {createElement:()=>({getContext:()=>ctx})}
globalThis.Path2D = class { moveTo(){} lineTo(){} closePath(){} }

const model = new HP9100B()
await model.setLidOpen(true)
model.scale.setScalar(1) // Measure the fabrication coordinates in mm.
model.updateMatrixWorld(true)
// In the keyboard close-up, the dish spans about 2/3 of the pitch.
// Measure the crest along the centreline, away from the raised corners.
const eight = model.controls.get('8').part
const pitch = eight.position.x - model.controls.get('7').part.position.x
const cap = eight.geometry.attributes.position
let crest = -Infinity, halfWidth = 0
for (let i=0;i<cap.count;i++) {
  if (Math.abs(cap.getY(i)) > .01 || cap.getZ(i) <= crest) continue
  crest = cap.getZ(i)
  halfWidth = Math.abs(cap.getX(i))
}
const ratio = 2*halfWidth/pitch
assert.ok(ratio >= .64 && ratio <= .69,'Key top / pitch: '+ratio)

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
// Both skins must have through holes, with solid material between them.
for (const name of ['Lower casting','Chassis tray']) {
  const tray = model.getObjectByName(name)
  const bores = tray.getObjectByName('Air inlet walls')
  assert.equal(bores.count,18)
  ray.far = 6
  for (let i=0;i<bores.count;i++) {
    const [x,,z] = bores.instanceMatrix.array.slice(i*16+12,i*16+15)
    for (const side of [-1,1]) {
      ray.ray.origin.set(x,5-3*side,z)
      ray.ray.direction.set(0,side,0)
      assert.equal(ray.intersectObject(tray).length,0,name+' blocked inlet '+i)
      ray.ray.origin.x += 7
      assert.ok(ray.intersectObject(tray).length,name+' missing material around inlet '+i)
    }
  }
}
ray.far = Infinity
for (const end of ['Front','Rear']) {
  const feet = model.getObjectsByProperty('name',end+' rubber foot')
  assert.equal(feet.length,2)
  for (const foot of feet) assert.equal(new Box3().setFromObject(foot,true).min.y,0)
}
const wafer = model.getObjectByName('Contact wafer')
const spindle = model.getObjectByName('Selector spindle and wiper')
const waferPose = wafer.matrixWorld.clone(), spindlePose = spindle.matrixWorld.clone()
const digits = model.settings.digits
model.setControl('digits',digits+1,false)
model.updateMatrixWorld(true)
assert.ok(wafer.matrixWorld.equals(waferPose))
assert.ok(!spindle.matrixWorld.equals(spindlePose))
model.setControl('digits',digits,false)
model.updateMatrixWorld(true)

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

// The rear seam of the CRT recess must stay below the sloping roof.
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

// Measure both shoulders and the centre of the gently bowed roof.
for (const z of [60,39,0,-72]) {
  const heights = [-154,0,154].map(x=>{
    ray.ray.origin.set(x,230,z)
    return ray.intersectObjects(paint)[0].point.y
  })
  const rise = heights[1]-(heights[0]+heights[2])/2
  assert.ok(rise>(z>=0?1:.5) && rise<1.8,'Casting crown at z='+z)
}
const bezel = model.getObjectByName('Moulded display bezel')
// The width of the ventilation opening should stay constant even
// where the plastic rim rises under the centre of the casting.
for (const x of [-152,-110,-53,0,53,110,152]) {
  ray.ray.origin.set(x,195,59.7)
  ray.ray.direction.set(0,1,0)
  const [soffit] = ray.intersectObject(casting)
  ray.ray.direction.set(0,-1,0)
  const [lip] = ray.intersectObject(bezel)
  const gap = soffit.point.y-lip.point.y
  assert.ok(Math.abs(gap-11.76)<.1,'Visor opening at x='+x)
}
ray.ray.direction.set(0,0,-1)
for (const side of [-1,1]) {
  // Adjacent points on the two front edges as they taper inwards.
  for (const [y,aluminium,plastic] of [[118,183,176],[130,181,175],
    [150,181,172],[170,178,170],[180,176,170],[189,174,150]]) {
    ray.ray.origin.set(side*aluminium,y,130)
    const [edge] = ray.intersectObjects(paint)
    ray.ray.origin.x = side*plastic
    const [rim] = ray.intersectObject(bezel)
    const recess = edge.point.z-rim.point.z
    assert.ok(recess>=0 && recess<3.5,'Display rim at y='+y)
  }
}
ray.ray.direction.set(0,-1,0)

// Both assemblies run from the reader towards the rolled rear edge.
// Test the hardware itself so a loose lead cannot mask a short assembly.
const crt = new Box3().setFromObject(model.getObjectByName('Cathode ray tube'),true)
const panel = new Box3().setFromObject(model.getObjectByName('A20 adjustment panel'),true)
const transformer = new Box3().setFromObject(model.getObjectByName('A20 T1 mains transformer'),true)
assert.ok(crt.max.z>35 && crt.min.z< -219,'CRT length')
assert.ok(panel.max.z>18 && panel.min.z< -227 && transformer.min.z< -219,'Supply length')
// The hinge rotates around X, so this clearance from the right card
// rail holds for the full arc, including the close pass near 8 degrees.
assert.ok(transformer.min.x>72,'Transformer at right rear rail')

// Opposing rays in the supply frame measure the gap under the four
// through bolts and along the lower flange, independent of the rake.
const supply = model.getObjectByName('A20 Power supply')
function contact(point,normal,part) {
  ray.ray.origin.set(...point).applyMatrix4(supply.matrixWorld)
  ray.ray.direction.set(...normal).transformDirection(supply.matrixWorld)
  return ray.intersectObject(model.getObjectByName(part))[0].distance
}
// Check the full width at the bottom, outside the transformer itself.
for (const x of [-51,0,52]) {
  const rear = contact([x,-242,10],[0,0,-1],'A20 adjustment panel')
  assert.ok(Math.abs(rear-8.5)<.01,'A20 support stops short at x='+x)
}
for (const x of [-34.5,21.5]) for (const y of [-164,-230]) {
  const seat = contact([x,y,20],[0,0,-1],'A20 adjustment panel')
  const core = contact([x,y,-20],[0,0,1],'A20 T1 mains transformer')
  assert.ok(Math.abs(seat+core-40)<.01,'T1 mounting at '+x+', '+y)
}
for (const x of [-34.5,-7,21.5]) {
  const foot = contact([x,-225,7],[0,-1,0],'T1 folded support')
  const core = contact([x,-255,7],[0,1,0],'A20 T1 mains transformer')
  assert.ok(Math.abs(foot+core-30)<.01,'T1 lower flange at '+x)
}
ray.ray.direction.set(0,-1,0)

// The back edge of the reader shelf sweeps across the front rails in
// the first degree of travel. Probe both rails, including their returns.
for (const x of [-159,-120,13,65]) for (const z of [40,43,44,44.95]) {
  ray.ray.origin.set(x,120,z)
  const [rail] = ray.intersectObject(model.getObjectByName('Logic chassis'))
  if (rail?.point.y>90) probes.push({name:'Front rail',x,y:rail.point.y,z})
}

// Measure the skinned geometry between solved poses. Both clamps of
// the mains leads ride on the supply while the signal loop spans the hinge.
const loop = model.getObjectByName('A20J27 service loop')
const mains = model.getObjectByName('T1 hinge leads')
function core(cable,i) {
  const point = new Vector3()
  for (let j=0;j<6;j++) point.add(cable.getVertexPosition(i*6+j,new Vector3()))
  return point.divideScalar(6)
}
const clips = model.animationClips().filter(clip=>clip.name.endsWith(' lid'))
assert.equal(clips.length,2)
for (const cable of [loop,mains]) {
  assert.ok(cable.isSkinnedMesh,cable.name+' missing rig')
  for (const clip of clips) {
    const tracks = new Set(clip.tracks.map(t=>t.name))
    for (const bone of cable.skeleton.bones) {
      assert.ok(tracks.has(bone.uuid+'.quaternion') && tracks.has(bone.uuid+'.position'),
        clip.name+' missing '+bone.name)
    }
  }
}
const closedMiddle = core(mains,14)
// Sample most densely near closing, when the clearances shrink.
for (const degrees of [0,.5,.75,1,2,5,8,10,15,25,45,65,86,40,0]) {
  model.hinge.rotation.x = -degrees*Math.PI/180
  model.interior.harness.bend(degrees/86)
  model.updateMatrixWorld(true)
  const end = new Vector3(-158,54,-233).applyMatrix4(model.lid.matrixWorld)
  assert.ok(core(loop,0).distanceTo(new Vector3(-183,103,-181))<.01,'Unseated A20J27 wire')
  assert.ok(core(loop,36).distanceTo(end)<.1,'Detached CRT loom')
  assert.ok(core(mains,0).distanceTo(new Vector3(25,-196,15))<.01,'Detached T1 lead')
  assert.ok(core(mains,28).distanceTo(new Vector3(-16,-264,62.5))<.1,'Detached T1 clamp')
  const sag = closedMiddle.distanceTo(core(mains,14))
  if (degrees===86) assert.ok(sag>2 && sag<8,'T1 lead flex')
  if (degrees===0) assert.ok(sag<.01,'T1 lead return')
  for (const [cable,target] of [[loop,154],[mains,127.5]]) {
    let length=0
    for (let i=1;i<cable.skeleton.bones.length;i++) length+=core(cable,i).distanceTo(core(cable,i-1))
    assert.ok(Math.abs(length-target)<1,cable.name+' length at '+degrees+' degrees')
  }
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
console.log('Verified the selector, feet, 18 air inlets, 19 boards, ejectors, bezel, roof profile, CRT, transformer mounting, lid travel, both cable rigs and four rear vents.')
