// A20J27 on the B9 sideboard. HP manual 09100-90034 figs. 7, 29 and
// 09100-47603 boot halves. Signal groups follow Top Case Wiring, sheet 2.
// The wire dressing, colours and service loop are estimated from photos.
import * as THREE from 'three'
import { box, cylinder, group, material, mesh } from './parts.js'

const V = THREE.Vector3
const axis = new V(1,0,0)
const up = new V(0,1,0)
const colours = [0xeee6d4,0xae7445,0x22222c,0xe9dfce,0xa64429,0xeae5d7,0x636e89,
  0xe8e1c6,0x38343a,0xe6e1d6,0xac6c38,0x373337,0xefeadd,0x8b4834,0xd6c4a4,0x39332e,0xdfddcb]
// Two rings of insulated wires around the central lead.
const wires = colours.map((colour,i) => {
  const a = i<7 ? i*Math.PI/3 : i*Math.PI/5+.17
  const r = i===0 ? 0 : i<7 ? 1.33 : 2.65
  return {colour,u:r*Math.cos(a),v:r*Math.sin(a)}
})

function plug(base,black) {
  const socket = group(base,'A20J27 card-edge connector',-183,73.9,-181)
  socket.rotation.y = -Math.PI/2
  const shell = material(0xbabab4,.44)
  const inset = material(0x787973,.48)
  // Leave a slot between the cheeks for the 1.6 mm laminate. The narrow
  // throat flares out over the ten pairs of gold fingers.
  const shape = new THREE.Shape()
  shape.moveTo(-22.8,.5)
  shape.lineTo(-22.8,13)
  shape.quadraticCurveTo(-22.8,15,-21,15.8)
  shape.lineTo(-10,20.2)
  shape.quadraticCurveTo(-9.1,20.6,-9.1,21.8)
  shape.lineTo(-9.1,30)
  shape.quadraticCurveTo(-9.1,31,-8,31)
  shape.lineTo(8,31)
  shape.quadraticCurveTo(9.1,31,9.1,30)
  shape.lineTo(9.1,21.8)
  shape.quadraticCurveTo(9.1,20.6,10,20.2)
  shape.lineTo(21,15.8)
  shape.quadraticCurveTo(22.8,15,22.8,13)
  shape.lineTo(22.8,.5)
  shape.closePath()
  const half = new THREE.ExtrudeGeometry(shape,{depth:4.3,curveSegments:4,
    bevelThickness:.48,bevelSize:.48,bevelSegments:3})
  for (const side of [-1,1]) {
    mesh(socket,half,shell,0,0,side*1.43).rotation.y = side<0 ? Math.PI : 0
  }
  const web = new THREE.ExtrudeGeometry(shape,{depth:2,bevelEnabled:false,curveSegments:4})
  // The mould parting line runs from the shoulders up to the cable outlet.
  const p = web.attributes.position
  for (let i=0;i<p.count;i++) if (p.getY(i)<9) p.setY(i,9)
  mesh(socket,web,inset,0,0,-1)
  for (const side of [-1,1]) box(socket,shell,3.6,9,2,side*20.95,4.8,0)
  // Small moulded polarity mark, mouth and lacing immediately above it.
  box(socket,black,1.8,.35,.09,6.6,29,6.23)
  box(socket,black,.86,.86,.09,6.6,27.7,6.23)
  cylinder(socket,inset,4.3,.48,0,31.38,0,24)
  cylinder(socket,black,3.68,2.3,0,35.05,0,24)
  box(socket,black,2.1,2.5,1.1,-.5,35.05,3.63,.23)
}

// Closed-machine coordinates in millimetres. As the lid rises, the bend
// above the boot pays out cable towards the hinge. Solve for the height
// of that bend so the bundle keeps its length at every sampled angle.
function serviceLoop(pivot,angle,t) {
  const lid = (x,y,z) => new V(x,y,z).sub(pivot).applyAxisAngle(axis,angle).add(pivot)
  const curve = h => new THREE.CatmullRomCurve3([
    new V(-183,103,-181), new V(-183,110,-181), new V(-183,109+.8*h,-184-2*t),
    new V(-182,110+h,-195-7*t), new V(-179,102+.91*h,-209-20*t),
    new V(-174,85,-220-27*t), lid(-175,57,-226), lid(-169,54,-233), lid(-158,54,-233)
  ])
  let low=5, high=30
  for (let i=0;i<9;i++) {
    const mid = (low+high)/2
    if (curve(mid).getLength()<154) low=mid
    else high=mid
  }
  return curve((low+high)/2)
}

// Sweep all the conductors as one mesh. Parallel transport the cross
// section through the bend and distribute twist between the fixed ties.
function bundle(path,angle) {
  const n = 36, sides = 6
  const {normals,binormals,tangents} = path.computeFrenetFrames(n,false)
  const roll = (i,dir) => Math.atan2(dir.dot(binormals[i]),dir.dot(normals[i]))
  const start = roll(0,axis), end = roll(n,up.clone().applyAxisAngle(axis,angle))
  const twist = Math.atan2(Math.sin(end-start),Math.cos(end-start))
  const vertices=[], colors=[], faces=[], directions=[]
  for (const {colour,u,v} of wires) {
    const tint = new THREE.Color(colour)
    for (let i=0;i<=n;i++) {
      const t=i/n
      const a=start+twist*t+2.6*Math.sin(Math.PI*t)
      const normal=normals[i].clone().applyAxisAngle(tangents[i],a)
      const binormal=new V().crossVectors(tangents[i],normal)
      const centre=path.getPointAt(t).addScaledVector(normal,u).addScaledVector(binormal,v)
      const index=vertices.length/3
      for (let j=0;j<sides;j++) {
        const b=j*Math.PI*2/sides
        const dir=normal.clone().multiplyScalar(Math.cos(b)).addScaledVector(binormal,Math.sin(b))
        vertices.push(...dir.clone().multiplyScalar(.64).add(centre).toArray())
        directions.push(...dir.toArray())
        colors.push(...tint.toArray())
        if (i===n) continue
        const k=index+j, next=index+(j+1)%sides
        faces.push(k,next,k+sides, next,next+sides,k+sides)
      }
    }
  }
  const geometry = new THREE.BufferGeometry()
  geometry.setAttribute('position',new THREE.Float32BufferAttribute(vertices,3))
  geometry.setAttribute('normal',new THREE.Float32BufferAttribute(directions,3))
  geometry.setAttribute('color',new THREE.Float32BufferAttribute(colors,3))
  geometry.setIndex(faces)
  return geometry
}

// Carry the tied harness behind the rear end plate. Four signals reach
// XA16, five go to XA15 and the rest join the CRT loom beside the saddle.
function lidLeads(upper,black) {
  const fixed = group(upper,'CRT harness')
  const a16 = upper.getObjectByName('A16 Vertical deflection amplifier')
  const a15 = upper.getObjectByName('A15 Horizontal deflection amplifier')
  for (const [i,{colour,u,v}] of wires.entries()) {
    const points = [new V(-158,54+u,-233+v),new V(-143,54+u,-233+v),
      new V(-119,55+u,-233+v),new V(-105+u,62,-230+v),
      new V(-101+u,89,-219+v),new V(-102+u,115,-212+v)]
    if (i<9) {
      const horizontal = i>=4
      const contact = horizontal ? [1,2,3,4,12][i-4] : i+1
      const side = horizontal ? 1 : -1
      const x = horizontal ? -2 : -104
      // Locate the back of the socket by the actual card fingers while
      // the upper assembly is detached. XA15 crosses above the neck.
      const card = horizontal ? a15 : a16
      const tip = card.localToWorld(new V((contact-8)*2.58,-31.5,-.8))
      if (horizontal) points.push(new V(-94,132+u,-201+v),new V(-73,142+u,-198+v),
        new V(-46,142+u,-198+v),new V(-19,142+u,-198+v),
        new V(-5,138+u,-194+v),new V(-2+u,135,-188+v))
      else points.push(new V(-103+u,130,-193+v))
      points.push(new V(x+u,tip.y-6,tip.z-6),new V(tip.x+side*5.5,tip.y+3.2,tip.z),
        new V(tip.x+side*1.6,tip.y+2.7,tip.z),tip)
    } else {
      // Lay two rows on the upper face of the four heavier neck wires
      // where they pass through the 10 mm lacing ring.
      const along = i<14 ? (11-i)*1.4 : (i-15)*1.4
      const above = i<14 ? 2.45 : 3.8
      const dx = .81*along+.585*above
      const dy = .81*above-.585*along
      points.push(new V(-108+u,126,-198+v),new V(-111+dx,125.5+dy,-182),
        new V(-111+dx,130+dy,-168))
    }
    const line = new THREE.CatmullRomCurve3(points)
    mesh(fixed,new THREE.TubeGeometry(line,points.length*7,.64,6),material(colour,.52))
  }
  for (const [x,y,z,r,angle] of [[-158,54,-233,3.75,0],[-119,55,-233,3.8,0],
    [-101,94,-218,3.8,1],[-46,142,-198,3.85,0]]) {
    const tie = cylinder(fixed,black,r,2.45,x,y,z,16)
    if (angle) tie.rotation.x=.31
    else tie.rotation.z=Math.PI/2
  }
}

export function addHarness(base,upper,pivot,lidAngle) {
  const black = material(0x38312c,.52)
  plug(base,black)
  lidLeads(upper,black)
  // Bake a small set of poses once, shared by WebGL and the GLB clips.
  const poses = 6
  const sample = t => bundle(serviceLoop(pivot,lidAngle*t,t),lidAngle*t)
  const geometry = sample(0)
  const morph = geometry.morphAttributes
  morph.position = []
  morph.normal = []
  for (let i=1;i<=poses;i++) {
    const {position,normal} = sample(i/poses).attributes
    morph.position.push(position)
    morph.normal.push(normal)
  }
  const jacket = material(0xffffff,.53)
  jacket.vertexColors = true
  const cable = mesh(base,geometry,jacket)
  cable.name = 'A20J27 service loop'
  const weights = (t,out) => {
    for (let i=0;i<poses;i++) out[i]=Math.max(0,1-Math.abs(t*poses-i-1))
    return out
  }
  return {
    bend(t) { weights(t,cable.morphTargetInfluences) },
    track(times,progress) {
      return new THREE.NumberKeyframeTrack(cable.uuid+'.morphTargetInfluences',
        times,progress.flatMap(t => weights(t,[])))
    }
  }
}
