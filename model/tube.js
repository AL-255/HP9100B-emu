// Lid components, after service manual 09100-90034 fig. 29 and the
// HP Memory Project's hp9100b_open_hr.jpg. Coordinates here are as viewed
// through the opened lid, with the top of the CRT at the display shelf.
import * as THREE from 'three'
import { box, group, label, loft, material, mesh } from './parts.js'
import { circuit } from './pcb.js'

export function addTube(hood) {
  const deck = group(hood,'Display electronics',0,151,15)
  deck.rotation.x = Math.PI/2
  const steel = material(0xc7c7bd,.31,.45)
  const bright = material(0xe1e1d9,.165,.62)
  const black = material(0x222222,.58)
  const grey = material(0x373f49,.4,.24)
  const brass = material(0xb79355,.34,.63)

  // Reuse a unit solid for the repeated brackets, fasteners and components.
  const block = new THREE.BoxGeometry()
  const round = new THREE.CylinderGeometry(1,1,1,24)
  function bar(parent,mat,x,y,z,w,h,d) {
    mesh(parent,block,mat,x,y,z).scale.set(w,h,d)
  }
  function drum(parent,mat,x,y,z,r,h,axis = 'z') {
    const part = mesh(parent,round,mat,x,y,z)
    part.scale.set(r,h,r)
    if (axis === 'z') part.rotation.x = Math.PI/2
    if (axis === 'x') part.rotation.z = Math.PI/2
  }
  function fastener(parent,x,y,z,mat = bright) {
    drum(parent,mat,x,y,z,2.9,1.7)
    bar(parent,black,x,y,z+.86,4,.65,.12)
  }

  // The broad rectangular face tapers into the round gun shield. Each
  // cross-section uses a superellipse, gradually relaxing to a circle.
  const tube = group(deck,'Cathode ray tube',-53,0,0)
  tube.rotation.x = -.142
  function section(y,w,h,p) {
    const power = t => Math.sign(t)*Math.pow(Math.abs(t),p)
    const ring = []
    for (let i=0; i<48; i++) {
      const a = i*Math.PI/24
      ring.push([w*power(Math.cos(a)),y,h*power(Math.sin(a))])
    }
    return [...ring,ring[0]]
  }
  box(deck,black,130,8,71,-53,-3,0,3)
  bar(deck,bright,-53,-8,36,113,2,1)
  bar(deck,black,-53,-6,36,21,13,4)
  const shoulder = section(-69,39,29,.67)
  loft(tube,bright,[
    section(-2,61,32,.24),section(-8,61,33,.24),section(-9,62,34,.24),
    section(-12,62,34,.24),section(-14,60,33,.24),section(-27,59,34,.28),
    section(-42,54,33,.39),section(-56,48,32,.53),shoulder
  ])
  loft(tube,grey,[shoulder,section(-81,31,27,.85),section(-94,25,25,1)])
  for (const [y,r,h,mat] of [
    [-95,28,6,black],[-101,27,6,grey],[-135,25,63,steel],
    [-168,26,5,grey],[-174,25,8,black],[-184,21,13,black],
    [-192,17,4,brass],[-196,18,6,black]
  ]) drum(tube,mat,0,y,0,r,h,'y')

  // Two folded saddles span the lid, tucked behind the tube and socket.
  for (const [y,z] of [[-70,-22],[-186,4]]) {
    bar(deck,steel,-57,y,z,191,14,3)
    bar(deck,bright,-57,y+6,z-4,191,2,8)
    for (const x of [-145,30]) {
      bar(deck,steel,x,y,z-4,14,13,8)
      fastener(deck,x,y,z+2)
    }
  }
  bar(deck,black,-53,-189,8,73,14,5)
  for (const x of [-83,-23]) fastener(deck,x,-189,11,brass)
  for (const x of [-95,-11]) {
    bar(deck,steel,x,-9,36,13,6,3)
    fastener(deck,x,-9,38)
  }

  for (const x of [-40,40]) {
    bar(tube,black,x,-141,-28,7,46,6)
    bar(tube,steel,x,-141,-32,8,54,2)
    addDeflection(tube,x<0)
  }

  // A20 carries A21 and the high-voltage board, behind the focus and
  // intensity access holes. The silver can is a filter capacitor.
  const supply = group(deck,'A20 Power supply',94,-8,-22)
  supply.rotation.x = -.201
  box(supply,steel,108,177,3,0,-81,0,1.2)
  for (const x of [-53,53]) bar(supply,steel,x,-81,-9.5,2,177,21)
  for (const x of [-47,47]) {
    for (const y of [-9,-154]) drum(supply,steel,x,y,-10,4,19)
  }
  for (const x of [-47,0,47]) fastener(supply,x,1,2)
  for (const y of [-31,-80,-129]) bar(supply,black,-51,y,1.6,2.4,27,.5)
  bar(supply,black,-16,-28,1.6,3.4,31,.5)
  for (const [i,text] of ['CAUTION','USE INSULATED','SCREWDRIVER FOR','ADJUSTMENTS'].entries()) {
    label(supply,text,28,i ? 3.6 : 4.8,-34,-10-i*4.1,1.95,i ? '#232425' : '#8c3631')
  }
  addHighVoltage(supply)
  label(supply,'FOCUS',18,4,17,-9,1.95,'#232425')
  label(supply,'INTENSITY',22,4,-36,-50,1.95,'#232425')
  const capacitor = group(supply,'Filter capacitor',3,-65,2)
  for (const [z,r,h,mat] of [[2,25,4,steel],[8,22,9,bright],
    [26,21,28,steel],[40,22,3,bright],[43,20,3,steel],[45,17,1,bright]]) {
    drum(capacitor,mat,0,0,z,r,h)
  }
  bar(capacitor,steel,0,0,2,62,9,4)
  for (const x of [-28,28]) fastener(capacitor,x,0,5)
  for (const [i,x] of [-37,-17,3].entries()) {
    drum(supply,black,x,-103,6,7,9)
    drum(supply,grey,x,-103,13,4.8,6)
    bar(supply,black,x,-103,16.1,6,1,.3)
    label(supply,'F'+(i+1),12,4,x,-114,1.95,'#242625')
  }
  box(supply,grey,64,48,21,0,-144,12,4)
  for (const x of [-26,26]) fastener(supply,x,-127,23)
  bar(supply,black,46,-54.5,25,8,6,47)
  bar(supply,steel,46,-50,25,9,3,47)
  addRegulator(supply)

  // A tied loom connects the neck socket to the two vertical boards.
  const route = [[-51,-197,20],[-88,-199,20],[-112,-169,9],
    [-115,-115,-6],[-117,-78,-18],[-98,-66,-20],[-81,-63,-21]]
  for (const [i,color] of [0x26211e,0xd3be89,0x943724,0x445161].entries()) {
    const line = new THREE.CatmullRomCurve3(route.map(([x,y,z]) =>
      new THREE.Vector3(x+i*1.8,y,z+i*1.3)))
    mesh(deck,new THREE.TubeGeometry(line,36,1.18,6),material(color))
  }
  for (const [x,y,z] of [[-112,-135,1],[-114,-87,-13],[-109,-169,11]]) {
    drum(deck,black,x,y,z,5,3,'y')
  }
}

// The three plug-in cards have the same style of edge-adjusted trimmer
// bank, with three slotted red knobs and a folded steel mounting strip.
function trimmers(b,x,y,side=1) {
  const {block,pin,silver,black,red,pad} = b
  block(silver,x,y,6,32,5,10)
  for (const dx of [-16,16]) {
    block(silver,x+dx,y,5.5,1.3,6,11)
    pin(silver,x+dx,y,1,2,1.6)
  }
  for (const dx of [-10,0,10]) {
    pin(black,x+dx,y+side*2.5,6,4,.9,'y')
    pin(red,x+dx,y+side*4.5,6,3.8,3.4,'y')
    block(black,x+dx,y+side*6.23,6,5,.15,.8)
    for (const d of [-3,0,3]) pad(x+dx+d,y-side*4)
  }
}

// HP 09100-90034 figures 18 and 20. Viewed flat, C2 occupies the left
// edge. The horizontal board has two large output cans, the vertical four.
function addDeflection(tube,vertical) {
  const b = vertical
    ? circuit(tube,'A16','Vertical deflection amplifier',
      'Moves the CRT beam up and down. Its three adjustments set character height, vertical position and spacing between the X, Y and Z registers.','-X')
    : circuit(tube,'A15','Horizontal deflection amplifier',
      'Steers the CRT beam from left to right to draw each register. Its three adjustments set line length, horizontal position and the right edge of the display.','-X')
  const {card,laminate,axial,can,track,block,pad,foil,silver,sand,black,green,red} = b
  card.position.set(vertical?-40:40,-141,-1)
  card.rotation.set(0,-Math.PI/2,-Math.PI/2)
  laminate(0,0,90,44)
  laminate(0,-24.5,41,5)
  for (let i=-7;i<=7;i++) {
    const x = i*2.6
    block(foil,x,-24.3,.09,1.95,5,.18)
    pad(x,-21)
    track(x,-21,x+i*.85,-17)
  }
  trimmers(b,-24,18)
  for (const y of [-17,-4,9]) {
    track(-41,y,-18,y)
    track(-18,y,-14,y+3)
    track(-14,y+3,39,y+3)
  }
  track(-40,-17,-40,14)
  track(12,12,18,18)
  track(18,18,31,18)
  track(31,18,33,12)
  for (const x of [-32,-22,-12]) track(x,13,x+3,9)
  axial(-40,-4,sand,19,3.9,'y',false)
  for (const x of vertical ? [2,15,27,36] : [23,35]) can(x,5,3.65,silver)
  for (const x of [-34,-26,-18,-10]) can(x,-16,1.85)
  if (vertical) {
    for (const x of [-34,-23,-15,2,27]) can(x,x>0?14:7,1.9)
    for (const x of [-31,-20,-11]) axial(x,2,green,5,1)
    for (const x of [7,10.5,14,17.5,21,24]) axial(x,14,x===14?black:sand,5,1)
    for (const x of [-34,-31,-28,-25,-20,-16,-13,-10,-7,-3,1,5,9,13,17]) {
      axial(x,-8,x<-6?sand:green,7,x<-6?.95:1.55)
    }
    axial(-23,-7,red,8,1.4,'y',false)
    axial(37,-9,red,13,2.45)
    axial(24,-9,red,13,2.45)
    for (const x of [18,30,41]) axial(x,-9,black,9,1)
  } else {
    for (const x of [-34,-26,-18,-10]) can(x,5,2)
    can(1,0,2)
    for (const x of [-35,-32,-29,-26,-23,-20,-17,-14,-11,-8]) axial(x,-5,sand,5,.94)
    for (const x of [-4,0,4,8,14]) {
      axial(x,10,sand,6,1.12)
      axial(x,-11,x===4?silver:green,9,1.45)
    }
    for (const x of [24,35]) axial(x,-10,green,14,2.25)
    axial(30,-11,red,7,1.15)
    axial(-6,-15,red,5,1.18,'y',false)
  }
  for (const x of [38,42]) pad(x,-19)
  const ink = '#fae4a3'
  label(card,vertical?'VERT':'HORIZ',10,2.6,38,19.7,.17,ink)
  label(card,'DEFL',10,2.6,38,17.1,.17,ink)
  b.finish()
}

// A21 is upright beside the large can, with fingers on the short side
// of the deck connector. Its component layout follows figure 23.
function addRegulator(supply) {
  const b = circuit(supply,'A21','Low-voltage power supply',
    'Regulates the −15 V supply for the calculator. Two more trimmers set the high voltage and correct astigmatism in the CRT spot.','-X')
  const {card,laminate,block,pad,axial,track,can,foil,silver,red,black,sand} = b
  card.position.set(46,-79,32)
  card.rotation.set(0,-Math.PI/2,Math.PI/2)
  laminate(0,0,43,61)
  laminate(24,7,5,34)
  for (let i=-7;i<=7;i++) {
    const y=7+2.17*i
    block(foil,24,y,.09,4.8,1.65,.18)
    track(21.5,y,16,y+i*.44)
    pad(16,y+i*.44)
  }
  trimmers(b,0,-25,-1)
  for (const [i,text] of ['H V','−15 V','ASTIG'].entries()) {
    label(card,text,8,2.4,(i-1)*10,-29.3,.2,'#fae4a3')
  }
  label(card,'09100-66521',19,2.8,-19.5,19,.2,'#fae4a3').rotation.z = Math.PI/2
  for (const x of [-18,-6,6,13]) track(x,-22,x,26)
  for (const y of [-18,-5,14,23]) {
    track(-18,y,-6,y)
    track(-6,y,1,y+3)
    track(1,y+3,14,y+3)
  }
  for (const [x,y] of [[-15,19],[-15,6],[-12,-16],[14,5],[16,24]]) can(x,y,1.95)
  can(9,19,3.7,silver)
  for (const [x,y,l,r] of [[4,12,10,2.2],[1,6,6,1.6],[-6,-3,21,3.2],[9,-14,13,3.3]]) {
    axial(x,y,silver,l,r,'x',false)
  }
  axial(-6,25,red,11,2.25,'x',false)
  for (const [x,y] of [[-15,14],[-15,11],[-14,1],[-5,15],[-5,18],[-5,21],
    [8,1],[12,-5],[-14,-9],[-14,-12],[-5,-10],[-3,-13],[-5,-16],[5,-20]]) {
    axial(x,y,y<0?black:sand,5,.93,'x')
  }
  b.finish()
}

// Under the A20 deck, the transformer and disc capacitors face the lid
// casting. The two controls project through to the panel (figures 7, 9).
function addHighVoltage(supply) {
  const b = circuit(supply,'A20A2','High-voltage power supply',
    'Produces about −3,500 V for the cathode-ray tube. The focus and intensity controls reach this board through the metal panel.','-Z')
  const {card,laminate,block,pin,axial,track,silver,black,red,sand,foil} = b
  card.position.set(-9,-41,-4.5)
  card.rotation.set(0,Math.PI,-Math.PI/2)
  laminate(0,0,85,76)
  const rust = material(0xa24a2e,.47)
  const blue = material(0x4e7298)
  label(card,'09100-66522 REV A',27,2.9,-20,36,.2,'#fae4a3')
  for (const [x,y] of [[-37,34],[37,34],[-37,-34],[37,-34]]) {
    pin(silver,x,y,-.5,2.2,5)
    pin(black,x,y,2.1,1.2,.2)
  }
  for (const [x,y] of [[19,27],[-22,-26]]) {
    pin(foil,x,y,2.5,5.8,5)
    pin(silver,x,y,5.3,5.3,.6)
    pin(black,x,y,-7,5.3,12)
    block(silver,x,y,-13.1,5,.25,.25)
  }
  for (const [x,y,axis] of [[-32,-2,'y'],[-32,-18,'y'],[28,16,'x'],[36,16,'x'],[32,-20,'x']]) {
    block(silver,x,y,2.1,axis==='x'?6:12,axis==='x'?12:6,4)
    pin(rust,x,y,8.8,8.6,4.6,axis)
  }
  pin(foil,-6,12,6,12,12)
  block(black,-6,12,13.5,46,8,5)
  for (const x of [-30,18]) {
    pin(black,x,12,8,3.8,15)
    pin(silver,x,12,15.8,2.4,1.2)
    block(black,x,12,16.45,3.2,.5,.2)
  }
  for (const x of [22,29,36]) axial(x,-4,black,7,1.2)
  for (const y of [-13,-17,-21]) axial(3,y,y===-21?red:sand,9,1.3,'x')
  for (const y of [-29,-9,-4,28]) track(-32,y,31,y)
  axial(-10,-3,black,20,2.45,'x',false)
  axial(-9,29,red,11,2.6,'x',false)
  axial(11,-33,blue,37,2.1,'x',false)
  for (const x of [-6,28]) pin(blue,x,-33,2.67,2.5,1.8,'x')
  b.can(-30,27,4.8,silver)
  for (let i=0;i<6;i++) block(black,-30,27,5,1,16,7,i*Math.PI/6)
  b.finish()
}
