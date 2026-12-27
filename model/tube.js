// Lid components, after service manual 09100-90034 fig. 29 and the
// HP Memory Project's hp9100b_open_hr.jpg. Coordinates here are as viewed
// through the opened lid, with the top of the CRT at the display shelf.
import * as THREE from 'three'
import { box, group, label, loft, material, mesh, texture } from './parts.js'
import { circuit } from './pcb.js'
import { addSupply } from './supply.js'

// The mirrored bell sits deep inside the lid. Approximate the shelf,
// racks and narrow daylight reflections around it with a small local
// environment map, without rendering the chassis into six more cameras.
function bellReflections() {
  const map = texture(512,256,ctx => {
    const room = ctx.createLinearGradient(0,0,0,256)
    for (const [y,color] of [[0,'#383742'],[.29,'#89878b'],[.41,'#d8dadb'],
      [.45,'#424049'],[.51,'#68646a'],[.63,'#262934'],[.91,'#383c39'],[1,'#211d18']]) {
      room.addColorStop(y,color)
    }
    ctx.fillStyle=room
    ctx.fillRect(0,0,512,256)
    for (const sign of [-1,1]) {
      function strip(x,y,w,h,color) {
        ctx.fillStyle=color
        ctx.fillRect(384+x*sign,y,w*sign,h)
      }
      strip(36,136,18,80,'#3c6861')
      strip(54,106,4,106,'#b6c4c1')
      strip(59,80,25,122,'#ccc3b6')
      strip(85,95,14,109,'#534c47')
      strip(19,73,4,107,'#fafaff')
      strip(27,79,2,104,'#b6cbd9')
      strip(61,68,10,79,'#fffcf9')
      strip(3,109,48,4,'#fcf9f7')
    }
  })
  map.mapping = THREE.EquirectangularReflectionMapping
  return map
}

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
  tube.rotation.x = -.202
  function section(y,w,h,p,slope=0) {
    const ring = []
    for (let i=0; i<64; i++) {
      // Intersect radial lines with the superellipse. Even the nearly
      // flat sides need enough normals for the glass reflections.
      const a = i*Math.PI/32, u = Math.cos(a), v = Math.sin(a)
      const r = (Math.abs(u)**(2/p)+Math.abs(v)**(2/p))**(-p/2)
      const z = h*r*v
      ring.push([w*r*u,y+slope*z,z])
    }
    return [...ring,ring[0]]
  }
  // Only a narrow gasket and a spring clip separate the bell from the
  // black display moulding. Seat it against the raked face of the window.
  loft(tube,black,[section(13.4,61.5,32,.22,.108),
    section(10.2,61.5,32,.22,.108),section(9,60,31,.24,.108),
    section(9,58.8,29.5,.26,.108)])
  const glass = new THREE.MeshPhysicalMaterial({
    color:0xd9ebeb,metalness:.97,roughness:.105,clearcoat:1,clearcoatRoughness:.07,
    envMap:bellReflections(),envMapIntensity:1.25
  })
  const shoulder = section(-84,35.5,28,.79)
  const bell = loft(tube,glass,[
    section(10,59.5,30,.26,.108),section(7,60,31,.26,.108),section(1,60,32,.26,.108),
    section(-.5,60.8,32.7,.26,.108),section(-2.5,60.8,32.7,.26,.108),
    section(-4,59.7,31.7,.26,.108),section(-6,59.2,31.5,.26,.1),
    section(-17,58,32.1,.29,.07),section(-31,55.8,32.6,.33,.04),
    section(-43,52.6,32.4,.39),section(-55,48.4,31.7,.49),
    section(-65,44,30.7,.58),section(-75,39.5,29.3,.69),shoulder
  ])
  bell.name = 'Aluminized CRT bell'
  // Dark coating around the transition to the neck, then a drawn shield
  // with rolled flanges on both ends.
  const coating = material(0x23252b,.27,.24)
  loft(tube,coating,[shoulder,section(-93,31.5,26,.87),
    section(-103,27,24.3,.98),section(-110,24.6,23.6,1),section(-114,24,23.6,1)])
  const shield = material(0x989d9c,.32,.65)
  const profile = [[24,-202],[25.1,-201.5],[25.25,-200.9],[25.25,-199.1],
    [24.7,-198.5],[24.7,-117.6],[25.35,-117],[25.35,-114.5],[24.6,-114]]
  mesh(tube,new THREE.LatheGeometry(profile.map(p=>new THREE.Vector2(...p)),48),
    shield).name = 'CRT neck shield'
  for (const [y,r,h,mat] of [
    [-112,26.1,5.6,black],[-115,25.8,1.3,grey],[-202,25.6,4,grey],
    [-209,25,10,black],[-222,21,16,black],[-232,17,4,brass],[-237,18,6,black]
  ]) drum(tube,mat,0,y,0,r,h,'y')

  // The steel retaining spring hugs the rim of the glass. The centre
  // pressure pad bears on the glass between the two fixing screws.
  box(tube,bright,110,4.5,1.3,0,5.8,32.7,.52)
  box(tube,black,22,11,3.3,0,9,34,1)
  for (const x of [-52,52]) {
    box(tube,steel,8,11,1.3,x,9,33.8,.5)
    fastener(tube,x,9,35)
  }

  // The upper folded support runs behind the glass bell and carries
  // the terminal strip on the supply side. The lower one holds the socket.
  for (const [x,y,z,w] of [[-45.5,-83,-24.25,207],[-53,-232,23,90]]) {
    bar(deck,steel,x,y,z,w,10.5,2)
    bar(deck,bright,x,y+5,z-2.5,w-1,1.5,5)
    for (const u of [x-w/2+7,x+w/2-7]) {
      bar(deck,steel,u,y,z-2.5,12,10,4)
      fastener(deck,u,y,z+1.5)
    }
  }
  bar(deck,black,-53,-232,28,68,14,8)
  for (const x of [-81,-25]) fastener(deck,x,-232,33,brass)

  for (const x of [-40,40]) {
    // Leave the connector slots clear for the plated tongues.
    for (const side of [-1,1]) bar(tube,black,x+.8+side*2.3,-172,-28,2.4,46,6)
    bar(tube,steel,x,-172,-32,8,54,2)
    addDeflection(tube,x<0)
  }

  // A20 carries both the supply board and the upright regulator.
  const supply = addSupply(deck)
  addHighVoltage(supply)
  addRegulator(supply)

  // A tied loom connects the neck socket to the two vertical boards.
  const route = [[-53,-228,54],[-85,-229,45],[-110,-205,31],
    [-113,-183,19],[-115,-130,3],[-117,-91,-16],[-98,-79,-21],[-81,-74,-21]]
  for (const [i,color] of [0x26211e,0xd3be89,0x943724,0x445161].entries()) {
    const line = new THREE.CatmullRomCurve3(route.map(([x,y,z]) =>
      new THREE.Vector3(x+i*1.8,y,z+i*1.3)))
    mesh(deck,new THREE.TubeGeometry(line,36,1.18,6),material(color))
  }
  for (const [x,y,z] of [[-111,-183,21],[-112,-130,5],[-114,-91,-14]]) {
    drum(deck,black,x,y,z,5,3,'y')
  }
}

// A folded channel supports the three ceramic trimmers. The terminals come
// out through its lower lip and the small red screw heads face the edge.
function trimmers(b,x,y,side,part) {
  const {card,block,pin,link,nickel,silver,black,red,pad} = b
  const panel = material(0xbab5a2,.41,.39)
  const face = y+side*1.6
  b.shade(x,y,17,4)
  block(panel,x,y,6,30,3.2,9)
  block(silver,x,y,10.6,31,4,.36)
  for (const sign of [-1,1]) {
    const end = x+15.6*sign
    block(nickel,end,y,5.5,.84,5,10.5)
    block(silver,end,y,.38,4.3,5.2,.76)
    pin(nickel,end,y,1.01,1.69,.94)
    block(black,end,y,1.51,2.6,.36,.1,sign*.87)
    pin(silver,end-sign*2,y-side*1.84,8.7,.77,.6,'y')
  }
  for (const dx of [-9,0,9]) {
    const u=x+dx
    pin(black,u,y,5.1,1.49,5,'y')
    pin(nickel,u,face+side*.8,5.1,3.8,1.25,'y')
    pin(red,u,face+side*1.85,5.1,3.54,1.45,'y')
    pin(red,u,face+side*2.7,5.1,3.2,.38,'y')
    block(black,u,face+side*2.93,5.1,5.8,.1,.71)
    for (const d of [-2.9,0,2.9]) {
      const v=y-side*3.86
      pad(u+d,v)
      link(nickel,u+d,v,.4,u+d,v,2.1,.34)
      link(nickel,u+d,v,2.1,u+d,y,2.1,.32)
    }
  }
  if (!part) return
  const stamp = label(card,part,14,2.2,x,y-side*1.69,8,'#282422')
  stamp.rotation.x = side*Math.PI/2
}

// Figure 18 and PA4TIM's vertical_amp.jpg. The two pairs of 2N3440
// outputs sit above the long row of resistors and glass diodes.
function verticalParts(b) {
  const {axial,resistor,diode,can,legend,track,sand,silver,green,brown,oxide,enamel} = b
  axial(-40.3,-4.6,sand,19.9,3.86,'y',false,28,'0.33 µF|100 VDC')
  for (const [i,x] of [0,12.7,25,34.15].entries()) {
    can(x,4.5,3.28,silver,'2N3440|RCA')
    legend(['Q6','Q12','Q5','Q13'][i],x-3.1,1,1.25)
  }
  for (const [i,x] of [-34.9,-25.8,-16.7,-8.5].entries()) {
    can(x,-15.5,1.59)
    legend(['Q3','Q1','Q9','Q8'][i],x-2.3,-19,1.35)
  }
  for (const [x,y] of [[-35,8.2],[-25,8.2],[-15.7,8.2],[-.7,12],[25,12]]) can(x,y)
  for (const [x,code] of [[-30,'80601'],[-20.4,'102A'],[-11.6,'51101']]) {
    resistor(x,3.6,code,'y',5.6,.88,x===-30?green:sand)
  }
  for (const [i,code] of ['56201','20011','19611','11021','30111','21511'].entries()) {
    resistor(3.8+3.06*i,12.2,code,'y',5.6,.82,i===5?green:i===2?brown:sand)
  }
  resistor(-36.1,-7.3,'30911','y',6,.84,green)
  resistor(-33.2,-7.3,'102A')
  resistor(-29.9,-7.3,'27411')
  diode(-26.9,-7.3,'y',3.3,.61,8.9,b.glaze)
  axial(-23.3,-5.1,enamel,8.4,1.68,'y',false,12,'.012|200 V')
  resistor(-19.8,-6.4,'102A','y',5.1,.87,brown)
  for (const x of [-16.8,-13.5,-10.4,-3.8]) diode(x,-6.14,'y',3.24,.55,8.65,b.glaze)
  axial(-7,-5.9,oxide,8.5,1.46,'y',false,12.1)
  resistor(-.4,-7.8,'10001','y',8.8,1.32,green)
  resistor(3.4,-7.8,'38301','y',8.8,1.32,green)
  axial(7.2,-7.8,silver,8.8,1.42,'y',false,13,'15 µF|20 V')
  resistor(10.9,-7.8,'101A','y',8.8,1.4,green)
  for (const [x,code] of [[15.4,'224A'],[27.2,'394A'],[38.1,'224A']]) {
    resistor(x,-7,code,'y',8.6,1.16,brown,14.5)
  }
  for (const x of [21.2,33]) resistor(x,-6.8,'473A','y',12.8,2.27,oxide,18.6)
  for (const [x,name] of [[40,'WHT/BLK'],[43,'WHT/RED']]) legend(name,x,-12,1.45,Math.PI/2)
  // The gold feed across the top of the board and the broken returns
  // between the transistor banks are visible on the component side.
  track(-42,16,-38,16,-35,13,-35,6,-38,6,-38,-20,-31,-20,-31,-16)
  track(-38,16,16,16,19,13,24,13)
  track(-30,-1,-30,3,-28,5,-28,12,-24,12,-24,6,-20,2,-12,2,-6,13,18,13)
  track(-20,-3,-20,0,-9,0,-5,10,3.8,10)
  track(-11.6,-1,-2,-1,1,2,17,2,17,7,26,7)
  track(13,1,39,1,41,-1,42,-19)
  track(24,4,27,1,31,1,31,5,34,5)
  track(-35,-12,-29,-12,-25,-16,-18,-16,-15,-19,-15,-21)
  track(-8,-10,-3,-15,4,-15,6,-13,11,-13)
  track(13,-1,18,-6,18,-15,21,-15)
}

// Figure 20. A15 has two opposing rows of small transistors and its
// high-voltage output stage uses only two cans and two 27 kΩ resistors.
function horizontalParts(b) {
  const {axial,resistor,diode,can,legend,track,sand,silver,green,brown} = b
  axial(-37.5,-3.8,sand,14.2,3.5,'y',false,19,'.1 µF|50 VDC')
  for (const [i,x] of [-30.6,-24.15,-17.7,-11.25,-4.8].entries()) {
    can(x,4.3)
    can(x,-14.9)
    legend('Q'+[1,12,7,6,11][i],x,1.12,1.15)
    legend('Q'+[5,2,3,4,13][i],x,-19,1.15)
  }
  can(8.4,-.3)
  diode(-30.6,-5)
  for (const [i,code] of ['75011','86611','21501','21511','46411','28701','10021','14711'].entries()) {
    resistor(-27.4+i*3.22,-5,code,'y',5,.89)
  }
  diode(-1.64,-5)
  for(const [i,code] of ['39211','31621','82511','61901','68101'].entries()) {
    resistor(1.5+i*3.2,10,code,'y',5,.92)
  }
  for (const x of [1.5,14.3]) resistor(x,-5,x<10?'75021':'10031')
  axial(1.5,-14.7,b.glaze,6.3,1.34,'y',false)
  axial(6,-12,silver,9.4,1.58,'y',false,13,'15 µF|20 V')
  resistor(10.1,-12,'101A','y',9.45,1.4,green,13)
  diode(14.3,-14.7)
  for (const x of [20.3,32.4]) {
    can(x,8.1,3.4,silver,'2N3440|RCA')
    resistor(x,-8,'273A','y',13.8,2.27,green,19)
  }
  resistor(26.1,-11,'394A','y',8.5,1.42,brown,13)
  for (const [y,name] of [[5,'WHT/ORN'],[-9,'WHT/BRN']]) {
    b.pad(41,y)
    legend(name,39.2,y-2.8,1.45)
  }
  track(-41,-16,-38,-16,-38,-11,-33,-11,-30.6,-8.6,-27,-8.6)
  track(-37,8,-30.6,8,-28,10,-11,10,-8,13,14,13,17,16,32,16,41,7)
  track(-28,5,-24,1,-6,1,-3,4,1,4)
  track(-30,-14,-21,-14,-18,-11,-5,-11,-2,-14,9,-14)
  track(2,5,12,5,15,2,21,2,21,7,32,7,36,3,41,3)
  track(17,-17,26,-17,26,-14,32,-14,37,-9,41,-9)
  track(17,-1,23,-1,27,-5,31,-5,37,-11,37,-17)
}

function addDeflection(tube,vertical) {
  const b = vertical
    ? circuit(tube,'A16','Vertical deflection amplifier')
    : circuit(tube,'A15','Horizontal deflection amplifier')
  const {card,laminate,finger,pad,track,legend} = b
  card.position.set(vertical?-40:40,-172,-1)
  card.rotation.set(0,-Math.PI/2,-Math.PI/2)
  laminate(0,0,90,44)
  laminate(0,-24.5,41,5)
  b.profile([[-45,22],[45,22],[45,-22],[20.5,-22],[20.5,-26.5],[20,-27],
    [-20,-27],[-20.5,-26.5],[-20.5,-22],[-45,-22]])
  // Positions 13 and 14 of this connector are deliberately left blank.
  for (let i=-7;i<=7;i++) {
    if (i===5 || i===6) continue
    const x=i*2.58
    finger(x,-24.3,1.94,5)
    if (i===7) { track(x,-22,x,-16,x-2,-14); continue }
    const u=x+i*.9
    track(x,-22,x,-20.8,u,-17,u,-15)
  }
  trimmers(b,-24,17,1,vertical?'2100–2534':'2100–2533')
  if (vertical) verticalParts(b)
  else horizontalParts(b)
  if (vertical) for (const x of [38,42]) pad(x,-19)
  legend(vertical?'VERT':'HORIZ',39,20,1.95)
  legend('DEFL',39,18,1.95)
  legend(vertical?'UP':'RIGHT',37,-20.6,1.51)
  legend(vertical?'DN':'LEFT',42,-20.6,1.51)
  label(card,vertical?'09100-66516':'09100-66515',19,2.6,32,19,-1.76,'#fae4a3').rotation.y=Math.PI
  b.finish()
}

// A21's gold fingers (+X on the bare card) point into A20 (-Z), with
// the trimmers (-Y on the card) exposed at the top (+Y). See figure 23.
function addRegulator(supply) {
  const b = circuit(supply,'A21','Low-voltage power supply')
  const {card,laminate,finger,axial,track,can,silver,black,sand,resistor,diode,legend} = b
  card.position.set(34,-98.5,28.5)
  card.rotation.set(0,-Math.PI/2,Math.PI)
  laminate(0,0,43,81)
  laminate(24,9.5,5,40)
  b.profile([[-21.5,-40.5],[-2,-40.5],[-1,-39.45],[1,-39.45],[2,-40.5],[16,-40.5],
    [16,-39.65],[21.5,-39.65],[21.5,-10.5],[26.5,-10.5],[26.5,29.5],
    [21.5,29.5],[21.5,39.65],[16,39.65],[16,40.5],[-21.5,40.5]])
  for (let i=-7;i<=7;i++) {
    if (i===-5 || i===-2) continue
    const y=9.5+2.54*i
    finger(24,y,4.8,1.93)
    track(21.5,y,18,y,15.3,y+1.47,11,y+1.47)
  }
  trimmers(b,0,-33.6,-1,'')
  for (const [i,text] of ['H V','−15 V','ASTIG'].entries()) legend(text,(i-1)*9,-38.75,1.83)
  legend('09100-66521',-19.55,29,2.21,Math.PI/2)
  legend('MADE IN U.S.A.',-19.55,9,1.92,Math.PI/2)
  legend('TP1',-18,-24.4,1.5)
  b.pin(b.foil,-15,-25.8,2.9,.44,5.8)
  b.pad(-15,-25.8)
  can(-14,26)
  can(-14,10.5,1.58,silver)
  can(-9.6,-22.8,1.58,silver)
  can(14,8)
  can(16.5,31)
  can(10.3,25.6,3.6,silver,'2N1701')
  legend('Q2',-13,13.6,1.6)
  for (const [x,y,l,r,mark] of [[5.2,16.6,12,2.5,'47 µF   35 V'],[1.8,10.2,7.4,1.48,'3.3 µF  35 V'],
    [-5.2,-4.3,24.5,3.2,'20 MFD  150 VDC'],[8.9,-18.9,15,3.2,'40 MFD  50 VDC']]) {
    axial(x,y,silver,l,r,'x',false,l+3.55,mark)
  }
  axial(-2.3,33.1,b.enamel,13,2.12,'x',false,17,'0.068 µF|200 VDC')
  for (const [x,y,code] of [[-2.5,28.3,'42201'],[-2.5,25.1,'153A'],[-12.3,18.6,'512A'],
      [-12.3,15.5,'683A'],[-12.3,7.4,'164A'],[-7.4,-9.4,'683A'],[-8.8,-12.5,'202A'],
      [-8.8,-15.6,'102A'],[-7.5,-26.7,'68111'],[-7.5,-29.2,'13311'],[3,-26.7,'16201'],
      [5.5,35.8,'132A'],[15.7,12.9,'161A'],[14,1,'103A'],[4.4,5.1,'683A'],[1.9,2.3,'103A']]) {
    resistor(x,y,code,'x',4.6,.87,code.endsWith('A')?b.brown:sand,6.85)
  }
  resistor(3.7,-23.5,'38311','x',10,1.11,b.green,13)
  resistor(-2.2,-.25,'471A','x',5.1,.9,b.brown)
  resistor(-16.5,-9.4,'474A','x',4,.86,sand,6)
  for (const [x,y] of [[-12.3,22],[-12.3,4.5],[-8.2,-19.4],[2.3,-9],[2.3,-12],[2.3,-15],
    [15.4,36],[13.6,-8.3],[13.6,-12.4]]) diode(x,y,'x',y===-12.4?7:4,.76)
  track(-15,-26,-15,-31,-8,-31,-8,-28,-6,-26,1,-26,1,-24,8,-24,12,-28,16,-28)
  track(-18,-9,-18,6,-15,9,-15,20,-12,23,-4,23,2,29,8,29)
  track(-9,-12,-5,-8,-3,-8,5,0,6,0,8,2,8,11)
  track(-12,4,-3,4,-1,6,3,6,4,7,4,10)
  track(-7,0,-8,1,-8,9,-4,13,-4,17,1,22,11,22)
  track(16,-16,13,-16,9,-12,5,-12,2,-9,-9,-9)
  track(16,35,18,35,18,31,14,27,10,27)
  track(-14,26,-9,26,-7,28,-7,32,-11,32)
  b.finish()
}

// Under the A20 deck, the transformer and disc capacitors face the lid
// casting. The two controls project through to the panel (figures 7, 9).
function addHighVoltage(supply) {
  const b = circuit(supply,'A20A2','High-voltage power supply')
  const {card,laminate,block,pin,axial,track,silver,black,foil,pad,link,nickel} = b
  card.position.set(-4.5,-45,-4.5)
  card.rotation.set(0,Math.PI,-Math.PI/2)
  laminate(0,0,85,76)
  const rust = material(0xae4d25,.43)
  const blue = material(0x486a9e,.39)
  const ferrite = material(0x35302c,.61)
  b.legend('09100-66522  REV A',-18,36,2.1)
  for (const [x,y] of [[-37,34],[37,34],[-37,-34],[37,-34],[-37,-10]]) {
    pin(nickel,x,y,-.5,2.1,5)
    pin(black,x,y,2.1,1.37,.2)
    pin(silver,x,y,2.19,.94,.17)
  }
  for (const [x,y] of [[13,29.5],[-22,-30.5]]) {
    for (const d of [-2.5,0,2.5]) {
      pad(x+8,y+d)
      link(nickel,x+5,y+d,2,x+8,y+d,.45,.5)
    }
    b.shade(x,y,6.5,6.5)
    pin(black,x,y,1.8,6.28,3.2)
    pin(foil,x,y,3.07,5.9,3.62)
    pin(x>0?silver:nickel,x,y,5.08,5.68,.68)
    pin(foil,x,y,5.7,1.85,.68)
    block(black,x,y,6.07,3.63,.57,.12,x>0 ? .85:-.29)
    pin(black,x,y,-2.45,5.45,3.4)
    block(nickel,x,y,-4.2,4.3,.45,.2,x>0?.85:-.29)
  }

  // Stand-off clips for the five high-voltage ceramic capacitors.
  for (const [x,y,axis] of [[-33,-1,'y'],[-33,-17.5,'y'],[28,16,'x'],[37,16,'x'],[34,-25,'x']]) {
    const vertical=axis==='x'
    block(silver,x,y,2.1,vertical?6:12,vertical?12:6,4)
    b.ceramic(rust,x,y,8.8,8.52,4.6,axis)
    for (const s of [-1,1]) {
      const u=x+(vertical?0:s*8.65), v=y+(vertical?s*8.65:0)
      pad(u,v)
      link(silver,u,v,.3,u,v,8.2)
    }
  }
  b.ceramic(b.brown,1,-30,4.6,4.2,1.25,'y')
  for (const x of [-2.5,4.5]) link(silver,x,-30,.2,x,-30,4.5)
  // Transformer windings pass under the iron clamp.
  b.shade(-6,8,15,13)
  pin(foil,-6,8,6,12,12)
  pin(material(0x9c6034),-6,8,12.3,10,.9)
  for (let i=0;i<7;i++) {
    const x = -17+i*3.5, y=21.5+Math.sin(i*.52)*1.6
    pad(x,y)
    link(nickel,x,y,.42,x*.78-1.4,17,4,.185)
    track(x,y,x,16)
  }
  block(ferrite,-6,8,10,41,13,5)
  box(card,ferrite,48,10,4,-6,8,14.22,1.21)
  block(black,-6,8,16.31,39,6.86,.23)
  block(ferrite,-6,8,16.52,37.8,5.81,.3)
  label(card,'9100–1415',16,2,-6,13.2,12.75,'#ccae73').rotation.x=-Math.PI/2
  for (const x of [-30,18]) {
    pin(black,x,8,8,3.8,15.92)
    pin(nickel,x,8,15.8,2.55,1.23)
    for (const a of [.77,-.8]) block(black,x,8,16.48+a*.04,3.2,.5,.2,a)
  }
  b.resistor(27.8,32,'153A','x',6,.85,b.brown,9.4)
  b.resistor(33,4,'683A','y',5.9,.94,b.brown,10.2)
  b.resistor(33,-9,'102A','x',5.4,.78,b.sand,8.11)
  b.resistor(28.5,-15.6,'105A','x',7.6,1.23,b.brown,12)
  b.resistor(-13.3,-20,'275A','x',10.8,1.86,black,16.2)
  b.resistor(-22,-12.3,'103A','y',6.78,.88,b.sand,15)
  b.resistor(39,-14,'103A','y',5.7,1.1,b.brown,9)
  for (const x of [9.3,13.6,17.8]) b.diode(x,-24.8,'y',4.48,.83,7)
  axial(-10,-4,black,23.4,1.64,'x',false,26.3)
  axial(-9,29,b.enamel,11,2.6,'x',false,15,'0.15 µF|80 VDC')
  axial(22,-22,b.enamel,10.4,2.53,-2.08,false,14.76,'0.1 µF|200 VDC')
  axial(11,-34,blue,37,2.1,'x',false,41,'29 MΩ')
  for (const x of [-6,28]) pin(blue,x,-34,2.67,2.5,1.8,'x')
  track(-15,-25,-13,-25,-13,-34,-9,-34)
  track(-15,-20,-5,-20,-5,-27,-2,-27,3,-27,8,-30,18,-30,28,-19)
  track(22,-4,27,-4,32,-9,39,-9,39,-15.6,35,-15.6)
  track(5,22,9,27,9,30,14,34,31,34,32,32)
  // Insulated jumpers bridge the open areas around the transformer.
  const orange = material(0xe57027,.4)
  for (const path of [
    [[-22,-21,.5],[-19,-21,4],[-8,-21.5,5],[1,-21,5],[5,-21,1]],
    [[13,-19,.5],[16,-13,4],[22,-1,4],[26,6,4],[29,10,1]]
  ]) {
    const curve = new THREE.CatmullRomCurve3(path.map(p => new THREE.Vector3(...p)))
    mesh(card,new THREE.TubeGeometry(curve,16,.62,6),orange)
    for (const [x,y] of [path[0],path.at(-1)]) pad(x,y)
  }
  b.can(-29,24,4.26,silver,'1854|0322')
  for (let i=0;i<12;i++) {
    const a = i*Math.PI/6
    block(black,-29+6.1*Math.cos(a),24+6.1*Math.sin(a),5.2,4.1,.88,6.26,a)
  }
  b.finish()
}
