// A20 viewed through the open lid. HP service manual 09100-90034,
// fig. 7 and pp. 55–56. Coordinates are in the plane of the supply deck.
import * as THREE from 'three'
import { box, cylinder, group, material, mesh, plate, texture } from './parts.js'

const slot = (x,y,r,h) => new THREE.Path()
  .absarc(x,y-h/2+r,r,Math.PI,2*Math.PI,false)
  .absarc(x,y+h/2-r,r,0,Math.PI,false)

function panel(supply,steel) {
  // Side reliefs, through slots and the two recessed screwdriver openings.
  const s = new THREE.Shape()
  s.moveTo(-53,7)
  s.lineTo(-53,-182)
  s.lineTo(51,-182)
  s.lineTo(54,-179)
  for (const y of [-118,-50]) s.absarc(54,y,7.6,-Math.PI/2,-Math.PI*1.5,true)
  s.lineTo(54,7)
  s.closePath()
  s.holes.push(slot(-10,-26,2.85,31),slot(39,-158,2.9,29))
  for (const [x,y] of [[-34,-55],[26,-20]]) {
    s.holes.push(new THREE.Path().absarc(x,y,6.2,0,2*Math.PI,true))
  }
  const face = new THREE.ExtrudeGeometry(s,{depth:2.5,bevelThickness:.25,bevelSize:.25,
    bevelSegments:2,curveSegments:8})
  const {position,uv} = face.attributes
  for (let i=0; i<uv.count; i++) uv.setXY(i,(position.getX(i)+54)/110,(position.getY(i)+184)/192)
  const ink = steel.clone()
  ink.map = texture(880,1536,ctx => {
    ctx.scale(8,8)
    ctx.fillStyle='#ffffff'
    ctx.fillRect(0,0,110,192)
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
    for (const [x,y,which] of [[26,-8,'FOCUS'],[-34,-43,'INTENSITY']]) {
      print(x,y,which,2.85)
      print(x,y-4,'ADJUST',2.65)
    }
    for (const [i,x] of [-40,-17,6].entries()) print(x,-126,'F'+(i+1),3.3)
    // A subtle contact shadow under the clamp and fuse carriers.
    for (const [x,y,r] of [[-11,80,24],[-40,113,8],[-17,113,8],[6,113,8]]) {
      const g = ctx.createRadialGradient(x,y,r-1,x,y,r+3)
      g.addColorStop(0,'#352e27b0')
      g.addColorStop(1,'#352e2700')
      ctx.fillStyle=g
      ctx.fillRect(x-r-3,y-r-3,2*r+6,2*r+6)
    }
  })
  mesh(supply,face,ink,0,0,-1.25).name='A20 adjustment panel'
  // The bent returns stop above the captive fastener in the outer casting.
  box(supply,steel,1.8,188,18,-52.2,-87.5,-10.5)
  for (const [y,h] of [[-17.5,48],[-84,51],[-164.5,32]]) {
    box(supply,steel,1.8,h,18,53.2,y,-10.5)
  }
}

// T1's leads turn toward the moving hinge leaf. The finer conductors
// pass under the folded CRT support to the terminal strip beside the bell.
function wiring(deck,supply,black) {
  const lead = (parent,colour,r,path) => {
    const curve = new THREE.CatmullRomCurve3(path.map(p => new THREE.Vector3(...p)))
    mesh(parent,new THREE.TubeGeometry(curve,path.length*4,r,6),material(colour,.53))
  }
  const cable = [[23,-170,15],[28,-183,22],[27,-202,25],[23,-214,24],
    [5,-227,30],[-12,-246,45],[-15,-258,64.85]]
  for (const [i,colour] of [0x332f2a,0x534239,0x918475].entries()) {
    lead(supply,colour,1.25,cable.map(([x,y,z])=>[x+(i-1)*2.2,y,z-(i-1)*1.3]))
  }
  box(deck,black,10,5.2,7,99,-249.4,95,1.2)
  const ivory = material(0xd3ccb2,.52)
  box(deck,ivory,27,8,10.3,34,-72,-18.15,1.1)
  for (let i=0;i<5;i++) {
    const x=25+i*4.4
    cylinder(deck,black,.94,.7,x,-72,-12.85,10).rotation.x=Math.PI/2
    const colour=[0xa0412a,0xb68443,0xe4d9c0,0x343236,0xd1bd81][i]
    lead(deck,colour,.74,[[62,-81,-14+i*1.5],[51,-81,-14+i*1.5],
      [x+3,-79,-15+i],[x,-75,-15+i*.5]])
  }
}

export function addSupply(deck) {
  const supply = group(deck,'A20 Power supply',114,-8,-19)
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
  for (const [x,y] of [[-42,-2],[10,-2],[48,-8],[48,-94],[48,-168]]) screw(supply,x,y,1.5)
  for (const x of [-48,48]) {
    for (const y of [-7,-171]) cylinder(supply,steel,2.8,18,x,y,-10.5,12).rotation.x=Math.PI/2
  }

  // C2 has a crimped outer lip and a dished end. The steel strap wraps
  // the can, with its three mounting ears folded down onto the deck.
  const can = group(supply,'Filter capacitor',-11,-80,1.5)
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
    mesh(supply,fuse,black,x,-113,1.5)
    mesh(supply,grip,black,x,-113,9.5)
    box(supply,inset,8,1.26,.24,x,-113,16.58).rotation.z=.7
  }

  // Blue enamel end bell on the rectangular stack of T1 laminations.
  const core = material(0x2d333c,.53,.39)
  const blue = material(0x344d6c,.37,.28)
  const transformer = group(supply,'A20 T1 mains transformer',-11,-164,1.5)
  box(transformer,core,71,69,27,0,0,13.5,1.8)
  plate(transformer,blue,71.7,69.6,2.6,3,0,0,28.3,.47)
  box(transformer,blue,45,57,23,0,0,39.4,5.3)
  for (const x of [-28,28]) for (const y of [-27,27]) {
    cylinder(transformer,nickel,4.1,.86,x,y,30,18).rotation.x=Math.PI/2
    screw(transformer,x,y,30.43)
  }

  // XA21 guides retain the ends of the board but leave the trimmers clear.
  for (const x of [32.3,37.3]) box(supply,black,2.8,42,6,x,-86,4.5)
  for (const y of [-110.5,-61.5]) {
    box(supply,steel,9,7,3.3,34,y,3.15)
    screw(supply,34,y,4.8)
  }
  for (const sign of [-1,1]) {
    const y=-76.5+sign*41.65
    box(supply,black,5.3,2,47,34.8,y,25,.55)
    for (const x of [33.05,36.55]) box(supply,black,1.45,3.1,44,x,y-sign*2.24,25)
    box(supply,black,8,8,5,34.8,y+sign*3,4,1)
  }
  wiring(deck,supply,black)
  return supply
}
