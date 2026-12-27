// A20 viewed through the open lid. HP service manual 09100-90034,
// fig. 7 and pp. 55–56. Coordinates are in the plane of the supply deck.
import * as THREE from 'three'
import { box, cylinder, group, material, mesh, plate, texture } from './parts.js'

const slot = (x,y,r,h) => new THREE.Path()
  .absarc(x,y-h/2+r,r,Math.PI,2*Math.PI,false)
  .absarc(x,y+h/2-r,r,0,Math.PI,false)

function panel(supply,steel) {
  // The narrow tongue supports T1 down to the hinge end. Step the two
  // corners in before the vents in the rolled edge of the casting.
  const s = new THREE.Shape()
  s.moveTo(-53,7)
  s.lineTo(-53,-198)
  s.lineTo(-49,-202)
  s.lineTo(-36,-202)
  s.lineTo(-31,-207)
  s.lineTo(-31,-234)
  s.lineTo(-28,-237)
  s.lineTo(9,-237)
  s.lineTo(12,-234)
  s.lineTo(12,-207)
  s.lineTo(17,-202)
  s.lineTo(50,-202)
  s.lineTo(54,-198)
  for (const y of [-143,-54]) s.absarc(54,y,7.6,-Math.PI/2,-Math.PI*1.5,true)
  s.lineTo(54,7)
  s.closePath()
  s.holes.push(slot(-10,-28,2.85,31),slot(39,-177,2.9,29))
  for (const [x,y] of [[-34,-58],[26,-23]]) {
    s.holes.push(new THREE.Path().absarc(x,y,6.2,0,2*Math.PI,true))
  }
  const face = new THREE.ExtrudeGeometry(s,{depth:2.5,bevelThickness:.25,bevelSize:.25,
    bevelSegments:2,curveSegments:8})
  const {position,uv} = face.attributes
  for (let i=0; i<uv.count; i++) uv.setXY(i,(position.getX(i)+54)/110,(position.getY(i)+240)/248)
  const ink = steel.clone()
  ink.map = texture(770,1736,ctx => {
    ctx.scale(7,7)
    ctx.fillStyle='#ffffff'
    ctx.fillRect(0,0,110,248)
    ctx.translate(54,8)
    ctx.textAlign='center'
    ctx.textBaseline='middle'
    const print = (x,y,text,size) => {
      ctx.font='bold '+size+'px Arial, sans-serif'
      ctx.fillText(text,x,-y)
    }
    ctx.fillStyle='#462523'
    print(-32,-12,'CAUTION !',4.2)
    ctx.fillStyle='#25272d'
    for (const [i,line] of ['USE INSULATED','SCREWDRIVER FOR','ADJUSTMENTS'].entries()) {
      print(-32,-19-4.1*i,line,2.84)
    }
    for (const [x,y,which] of [[26,-11,'FOCUS'],[-34,-46,'INTENSITY']]) {
      print(x,y,which,2.85)
      print(x,y-4,'ADJUST',2.65)
    }
    for (const [i,x] of [-40,-17,6].entries()) print(x,-139,'F'+(i+1),3.3)
    // A subtle contact shadow under the clamp and fuse carriers.
    for (const [x,y,r] of [[-11,92,24],[-40,126,8],[-17,126,8],[6,126,8]]) {
      const g = ctx.createRadialGradient(x,y,r-1,x,y,r+3)
      g.addColorStop(0,'#352e27b0')
      g.addColorStop(1,'#352e2700')
      ctx.fillStyle=g
      ctx.fillRect(x-r-3,y-r-3,2*r+6,2*r+6)
    }
  })
  mesh(supply,face,ink,0,0,-1.25).name='A20 adjustment panel'
  // Interrupt the outer return around the two side reliefs. The second
  // one straddles the captive fastener in the sloping roof.
  box(supply,steel,1.8,202,18,-52.2,-96,-10.5)
  for (const [y,h] of [[-20,50],[-98,70],[-175,44]]) {
    box(supply,steel,1.8,h,18,53.2,y,-10.5)
  }
  // Two folded end tabs follow the back of the display recess down
  // towards the reader clips. Leave the centre open between the tabs.
  for (const x of [-46,37]) {
    box(supply,steel,11,1.8,52,x,8.6,26,.45).rotation.x = -.108
    box(supply,steel,11,6,1.8,x,9.25,51,.4)
  }
}

// T1's leads turn toward the moving hinge leaf. The finer conductors
// pass under the folded CRT support to the terminal strip beside the bell.
function wiring(deck,supply,black) {
  const lead = (parent,colour,r,path) => {
    const curve = new THREE.CatmullRomCurve3(path.map(p => new THREE.Vector3(...p)))
    mesh(parent,new THREE.TubeGeometry(curve,path.length*4,r,6),material(colour,.53))
  }
  const cable = [[28,-196,15],[34,-211,20],[33,-234,21],[24,-243,24],
    [3,-246,29],[-12,-254,43],[-16,-264,62.5]]
  for (const [i,colour] of [0x332f2a,0x534239,0x918475].entries()) {
    lead(supply,colour,1.25,cable.map(([x,y,z])=>[x+(i-1)*2.2,y,z-(i-1)*1.3]))
  }
  box(deck,black,10,5.2,7,99,-249.4,95,1.2)
  const ivory = material(0xd3ccb2,.52)
  box(deck,ivory,27,8,10.3,34,-83,-18.15,1.1)
  for (let i=0;i<5;i++) {
    const x=25+i*4.4
    cylinder(deck,black,.94,.7,x,-83,-12.85,10).rotation.x=Math.PI/2
    const colour=[0xa0412a,0xb68443,0xe4d9c0,0x343236,0xd1bd81][i]
    lead(deck,colour,.74,[[63,-92,-14+i*1.5],[51,-92,-14+i*1.5],
      [x+3,-90,-15+i],[x,-86,-15+i*.5]])
  }
}

export function addSupply(deck) {
  const supply = group(deck,'A20 Power supply',115,-3.2,-19)
  supply.rotation.x = -.201
  const steel = material(0xc5c8ca,.45,.36)
  const nickel = material(0xd8d6cc,.3,.62)
  const black = material(0x18191b,.43,.1)
  const turned = (section,n=24) => new THREE.LatheGeometry(
    section.map(p=>new THREE.Vector2(...p)),n).rotateX(Math.PI/2)
  const head = turned([[3,0],[3.25,.4],[3.25,.78],[2.61,.85],
    [2.61,1.54],[2.1,2.28],[1.23,2.6],[0,2.6]],12)
  function screw(parent,x,y,z) {
    mesh(parent,head,nickel,x,y,z)
    for (const a of [.34,.34+Math.PI/2]) {
      box(parent,black,3.34,.6,.35,x,y,z+2.5).rotation.z = a
    }
  }

  panel(supply,steel)
  for (const [x,y] of [[-42,-2],[10,-2],[48,-8],[48,-105],[48,-193]]) screw(supply,x,y,1.5)
  for (const x of [-48,48]) {
    for (const y of [-7,-192]) cylinder(supply,steel,2.8,18,x,y,-10.5,12).rotation.x=Math.PI/2
  }

  // C2 has a crimped outer lip and a dished end. The steel strap wraps
  // the can, with its three mounting ears folded down onto the deck.
  const can = group(supply,'Filter capacitor',-11,-92,1.5)
  const shell = material(0xc9c3b0,.34,.56)
  const band = material(0xced1ca,.38,.38)
  mesh(can,turned([[0,.25],[22,.25],[23.2,1.4],[23.2,62.1]],56),shell)
  mesh(can,turned([[23.2,62.1],[23.45,62.8],[23.45,63.62],[23.2,64.1],
    [23.15,65.3],[22.8,66],[22,66.4],[16.3,66.4],[15.62,66.07],[15,64.8],
    [14.3,64.5]],56),material(0xc5b384,.3,.62))
  mesh(can,turned([[14.3,64.5],[12.1,64],[8,63.55],[0,63.4]],56),material(0x918c7c,.43,.6))
  mesh(can,turned([[23.28,1.8],[24.25,1.8],[24.25,19.8],[23.95,20.2],
    [23.28,20.2],[23.28,1.8]],48),band)
  for (const angle of [106,180,320]) {
    const ear = group(can,'Clamp foot')
    ear.rotation.z=angle*Math.PI/180
    plate(ear,band,13.5,10.4,1.6,2,29.4,0,.8,.22)
    box(ear,band,1.7,10.4,4.5,24.5,0,2.65,.42)
    screw(ear,31.5,0,1.6)
  }
  // The bolt faces away from the fuse carriers at the foot of the can.
  const clamp = group(can,'Band screw')
  clamp.rotation.z = Math.PI*.88
  for (const x of [-1.65,1.65]) box(clamp,band,1.1,6.8,16,x,-27,10.4,.35)
  cylinder(clamp,nickel,1.32,8,0,-27,10.4,12).rotation.z=Math.PI/2
  cylinder(clamp,nickel,2.1,1.8,3.6,-27,10.4,6).rotation.z=Math.PI/2

  const fuse = turned([[0,0],[8.4,0],[8.4,2.1],[7.8,2.9],[6.4,3],[6.4,6.9],
    [7,7.5],[7,13.7],[6.5,14.6],[5.5,15],[0,15]])
  const ridges = new THREE.Shape(Array.from({length:48},(_,i) => {
    const a=i*Math.PI/24, r=i%2?6.9:7.34
    return new THREE.Vector2(r*Math.cos(a),r*Math.sin(a))
  }))
  const grip = new THREE.ExtrudeGeometry(ridges,{depth:5.2,bevelEnabled:false})
  const inset = material(0x060606)
  for (const x of [-40,-17,6]) {
    mesh(supply,fuse,black,x,-126,1.5)
    mesh(supply,grip,black,x,-126,9.5)
    box(supply,inset,8,1.26,.24,x,-126,16.58).rotation.z=.7
  }

  // Offset the blue end bell and laminations from C2's centreline.
  // The left flange swings past the rear card rail as the lid rises.
  const core = material(0x2d333c,.53,.39)
  const blue = material(0x344d6c,.37,.28)
  const transformer = group(supply,'A20 T1 mains transformer',-6.5,-197,1.5)
  box(transformer,core,71,82,27,0,0,13.5,1.8)
  plate(transformer,blue,71.7,82.6,2.6,3,0,0,28.3,.47)
  box(transformer,blue,45,68,23,0,0,39.4,5.3)
  for (const x of [-28,28]) for (const y of [-33,33]) {
    cylinder(transformer,nickel,4.1,.86,x,y,30,18).rotation.x=Math.PI/2
    screw(transformer,x,y,30.43)
  }

  // XA21 guides retain the ends of the board but leave the trimmers clear.
  for (const x of [32.3,37.3]) box(supply,black,2.8,42,6,x,-108,4.5)
  for (const y of [-132.5,-83.5]) {
    box(supply,steel,9,7,3.3,34,y,3.15)
    screw(supply,34,y,4.8)
  }
  for (const sign of [-1,1]) {
    const y=-98.5+sign*41.65
    box(supply,black,5.3,2,47,34.8,y,25,.55)
    for (const x of [33.05,36.55]) box(supply,black,1.45,3.1,44,x,y-sign*2.24,25)
    box(supply,black,8,8,5,34.8,y+sign*3,4,1)
  }
  wiring(deck,supply,black)
  return supply
}
