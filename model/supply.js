// A20 viewed through the open lid. HP service manual 09100-90034,
// fig. 7 and pp. 55–56. Coordinates are in the plane of the supply deck.
import * as THREE from 'three'
import { box, cylinder, group, material, mesh, plate, texture } from './parts.js'

const slot = (x,y,r,h) => new THREE.Path()
  .absarc(x,y-h/2+r,r,Math.PI,2*Math.PI,false)
  .absarc(x,y+h/2-r,r,0,Math.PI,false)

function panel(supply,steel) {
  // Back of the removed tray in AnalogMiko's 9100_06, viewed from the
  // opposite side here. A single full-width sheet reaches the rear roll.
  const s = new THREE.Shape()
  s.moveTo(-53,7)
  s.lineTo(-53,-244)
  s.lineTo(54,-244)
  s.lineTo(54,-198)
  // Open-sided cable relief below the two half-round clearance cuts.
  s.lineTo(47,-198)
  s.quadraticCurveTo(43,-198,43,-194)
  s.lineTo(43,-167)
  s.quadraticCurveTo(43,-163,47,-163)
  s.lineTo(54,-163)
  for (const y of [-143,-54]) s.absarc(54,y,7.6,-Math.PI/2,-Math.PI*1.5,true)
  s.lineTo(54,7)
  s.closePath()
  s.holes.push(slot(-10,-28,2.85,31))
  for (const [x,y] of [[-34,-58],[26,-23]]) {
    s.holes.push(new THREE.Path().absarc(x,y,6.2,0,2*Math.PI,true))
  }
  const face = new THREE.ExtrudeGeometry(s,{depth:2.5,bevelThickness:.25,bevelSize:.25,
    bevelSegments:2,curveSegments:8})
  // The adjustment legends and contact shadows belong to the front
  // only. Sample bare metal on the back, cut walls and turned edges.
  const {position,normal,uv} = face.attributes
  for (let i=0; i<uv.count; i++) {
    if (normal.getZ(i)>.99) uv.setXY(i,(position.getX(i)+54)/110,(position.getY(i)+246)/254)
    else uv.setXY(i,0,0)
  }
  const ink = steel.clone()
  ink.map = texture(770,1778,ctx => {
    ctx.scale(7,7)
    ctx.fillStyle='#ffffff'
    ctx.fillRect(0,0,110,254)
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
  // The long folded edge faces the CRT. The opposite edge is flat.
  box(supply,steel,1.8,222,18,-52.2,-106,-10.5)
  box(supply,steel,1.8,26,6,-52.2,-230,-4.5)
  // Two folded end tabs follow the back of the display recess down
  // towards the reader clips. Leave the centre open between the tabs.
  for (const x of [-46,37]) {
    box(supply,steel,11,1.8,52,x,8.6,26,.45).rotation.x = -.108
    box(supply,steel,11,6,1.8,x,9.25,51,.4)
  }
}

// The rear winding, terminal strip and axial can face the inside of
// the lid. Keep them shallow at the rolled end where the roof drops.
function rearComponents(supply,steel,nickel,black) {
  const rear = group(supply,'A20 rear terminals')
  const wrap = material(0x323031,.54)
  const brown = material(0x513224,.46)
  const brass = material(0xc0aa75,.33,.55)
  const wire = (color,path,r=.85) => {
    const curve = new THREE.CatmullRomCurve3(path.map(v=>new THREE.Vector3(...v)))
    mesh(rear,new THREE.TubeGeometry(curve,24,r,6),material(color,.48))
  }
  // Insulating wrap and steel end cheeks behind the blue end bell.
  box(rear,black,54,54,4,-6.5,-193,-3.5,1.6)
  box(rear,wrap,46,52,17,-6.5,-193,-10.5,6)
  for (const x of [-31,18]) {
    box(rear,steel,2.8,54,13,x,-193,-8,1.2)
    box(rear,nickel,4,54,1.4,x,-193,-14.7,.6)
  }
  box(rear,brown,8,52,5,23,-193,-5,1.3)
  // Solder tags and the row of short returns beside the winding.
  for (let i=0;i<8;i++) {
    const y=-215+i*6.3
    box(rear,nickel,2.8,1.3,7,23,y,-10,.39)
    cylinder(rear,nickel,1.45,2.65,23,y,-13,10).rotation.x=Math.PI/2
    wire(i===4?0xa2a04f:0xc7c6b7,[[23,y,-13],[28,y,-16],[36,y,-13],
      [38,y+1,-6],[35,y+2,-2]])
  }
  // A second can lies crosswise between the two transformers.
  cylinder(rear,brass,9,63,-9,-148,-11.1,36).rotation.z=Math.PI/2
  for (const side of [-1,1]) {
    const x=-9+side*31.5
    cylinder(rear,brass,9.3,1.6,x,-148,-11.1,32).rotation.z=Math.PI/2
    cylinder(rear,brown,6.7,1.8,x,-148,-11.1,24).rotation.z=Math.PI/2
    cylinder(rear,nickel,1.65,4.3,x+side,-148,-11.1,12).rotation.z=Math.PI/2
  }
  for (const x of [-31,14]) cylinder(rear,steel,9.55,4,x,-148,-11.1,28).rotation.z=Math.PI/2
  // XA21 has two unused positions. Its solder tails line up with the
  // gold fingers of the vertical regulator on the other side of A20.
  box(rear,material(0x268780,.53),9,42,5,34.8,-108,-4,.75)
  for (let i=-7;i<=7;i++) {
    if (i===-5 || i===-2) continue
    const y=-108-i*2.54
    for (const x of [32.6,37]) {
      cylinder(rear,nickel,.62,3.8,x,y,-8.2,8).rotation.x=Math.PI/2
    }
  }
  // Three insulated fuse clips and the loom to the regulator socket.
  for (const x of [-40,-17,6]) {
    cylinder(rear,brown,6.1,8,x,-126,-5.5,20).rotation.x=Math.PI/2
    cylinder(rear,black,5.5,1.4,x,-126,-9.5,20).rotation.x=Math.PI/2
    box(rear,nickel,4,1.5,4,x,-131,-9)
  }
  const colors=[0xd4c995,0x93422c,0x313331,0x446359,0xdda74a,0x73503f]
  for (let i=0;i<colors.length;i++) {
    const y=-108-[7,5,3,1,-1,-4][i]*2.54
    // Land on the edge of A20A2, clear of the ceramic clips.
    const x=-25.25-i*2.54
    cylinder(rear,nickel,1,3.6,x,-86,-6.5,10).rotation.x=Math.PI/2
    wire(colors[i],[[32.6,y,-9],[17,y-2,-13],[5-i*3,-128+i*1.8,-15-i],
      [-30-i*2,-122,-15],[x,-94,-12],[x,-86,-8]])
  }
  wire(0x9c342a,[[25,-148,-11],[34,-145,-11],[38,-134,-8],[37,-125.78,-9]])
  for (const [i,x] of [-40,-17,6].entries()) {
    wire(colors[i],[[x,-131,-10],[x+5,-134,-16],[6+i*4,-135,-18],
      [19+i*2,-111,-15],[32.6,-108+i*7.62,-9]])
  }
  wire(0x403c34,[[23,-171,-13],[29,-158,-18],[24,-134,-15],[6,-131,-10]])
  wire(0x343130,[[-43,-148,-11],[-47,-159,-12],[-44,-170,-13],[-32,-174,-8]],1.2)
}

// Extrude a side elevation across the supply. The profile is in deck
// (Y,Z), with Z positive towards the exposed face of the transformer.
function section(parent,mat,path,x,width) {
  const shape = new THREE.ExtrudeGeometry(path,{
    depth:width,bevelEnabled:false,curveSegments:6
  }).rotateX(Math.PI/2).rotateZ(Math.PI/2)
  return mesh(parent,shape,mat,x)
}

function mounting(supply,steel,nickel,screw) {
  const enamel = material(0xd7d5c6,.54,.1)
  const supports = group(supply,'A20 mounting hardware')
  // At each fixing the turned spacer meets a flared boss on the lid.
  // Depth and tangent of the casting vary with the slope and crown.
  for (const [x,y,depth,dx,dy] of [
    [-47,-6,28.48,.008,.010],[42,-6,27.34,.018,.015],
    [-47,-192,25.57,0,-.046],[48,-206,24.58,0,-.098]
  ]) {
    const boss = new THREE.CylinderGeometry(3.4,4.2,depth-17,20)
      .rotateX(Math.PI/2).translate(0,0,-(depth+17)/2)
    const v=boss.attributes.position
    for (let i=0;i<v.count;i++) {
      if (v.getZ(i)<-18) v.setZ(i,-depth+dx*v.getX(i)+dy*v.getY(i))
    }
    mesh(supports,boss,enamel,x,y,0)
    cylinder(supports,steel,2.8,15.5,x,y,-9.25,12).rotation.x=Math.PI/2
    screw(supports,x,y,1.5)
  }

  // The foot sits on the solid web between the two right-hand vents.
  // Its two ribs bear against the underside of the mounting shelf.
  const foot = new THREE.Shape()
  foot.moveTo(-235.5,-16.9)
  foot.lineTo(-230,-19.86)
  foot.lineTo(-228.8,-17.6)
  foot.lineTo(-234.3,-14.64)
  foot.closePath()
  section(supports,enamel,foot,-26,32)
  const rib = new THREE.Shape()
  rib.moveTo(-234.3,-14.64)
  rib.lineTo(-228.8,-17.6)
  rib.lineTo(-219,-1.5)
  rib.lineTo(-234,-1.5)
  rib.closePath()
  for (const x of [-23,-1]) section(supports,enamel,rib,x,4)

  // A transverse angle bears against the bottom of the stack. Keep
  // the few millimetres of panel beyond it visible from the hinge.
  const bend = new THREE.Shape()
  bend.moveTo(-243.5,1.5)
  bend.lineTo(-243.5,2.9)
  bend.quadraticCurveTo(-241,2.9,-241,5.4)
  bend.lineTo(-241,13.5)
  bend.lineTo(-238,13.5)
  bend.lineTo(-238,1.5)
  bend.closePath()
  section(supports,steel,bend,-53,107).name='T1 folded support'
  for (const x of [-34.5,21.5]) {
    // The top lugs turn up against the iron. The lower screws enter
    // through the return, visible when looking up from the hinge.
    plate(supports,steel,11.5,12,1.8,2,x,-150,2.4,.3)
    box(supports,steel,11.5,1.8,11,x,-155.1,8,.3)
    screw(supports,x,-149.4,3.3)
    const end=group(supports,'T1 lower fixing',x,-241,8.2)
    end.rotation.x=Math.PI/2
    cylinder(end,nickel,4.1,.8,0,0,.4,16).rotation.x=Math.PI/2
    screw(end,0,0,.8)
    for (const y of [-164,-230]) {
      cylinder(supports,nickel,4,.8,x,y,-1.9,16).rotation.x=Math.PI/2
      cylinder(supports,steel,3.4,2.6,x,y,-3.6,6).rotation.x=Math.PI/2
    }
  }
}

// Hinge clamp for the moving leads and the fixed terminal strip beside the bell.
function wiring(deck,black) {
  box(deck,black,10,5.2,7,99,-249.4,95,1.2)
  const ivory = material(0xd3ccb2,.52)
  box(deck,ivory,27,8,10.3,34,-83,-18.15,1.1)
  for (let i=0;i<5;i++) {
    const x=25+i*4.4
    cylinder(deck,black,.94,.7,x,-83,-12.85,10).rotation.x=Math.PI/2
    const colour=[0xa0412a,0xb68443,0xe4d9c0,0x343236,0xd1bd81][i]
    const path = new THREE.CatmullRomCurve3([
      new THREE.Vector3(63,-92,-14+i*1.5),new THREE.Vector3(51,-92,-14+i*1.5),
      new THREE.Vector3(x+3,-90,-15+i),new THREE.Vector3(x,-86,-15+i*.5)])
    mesh(deck,new THREE.TubeGeometry(path,16,.74,6),material(colour,.53))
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
  mounting(supply,steel,nickel,screw)
  rearComponents(supply,steel,nickel,black)
  for (const [x,y] of [[10,-2],[48,-105]]) screw(supply,x,y,1.5)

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
  wiring(deck,black)
  return supply
}
