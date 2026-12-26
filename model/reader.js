// HP 9100B service manual, figures 6 and 30. A40 is the transverse unit
// just behind the keyboard. Its logic board faces the rear of the machine.
// Component banks after PA4TIM's cardreaderlogic.jpg and AnalogMiko's photo 11.
import * as THREE from 'three'
import { box, cylinder, group, label, material, mesh } from './parts.js'
import { circuit } from './pcb.js'

export function addReader(base) {
  const b = circuit(base,'A40','Magnetic card reader')
  const {card,laminate,block,pin,can,track,axial,finger,silver,red,black} = b
  card.position.set(-50,68.5,74.5)
  card.rotation.y = Math.PI

  // A front backing plate carries the circuit board and the transport.
  const steel = material(0xadada3,.37,.46)
  const frame = group(card,'Reader mounting plate')
  box(frame,steel,322,62,2,-49,0,-5,1)
  box(frame,steel,322,2,9,-49,-30,-8)
  for (const x of [-202,-184,78,100]) {
    pin(silver,x,0,-6.6,2.7,1.4)
    block(black,x,0,-7.33,3.5,.6,.12)
  }
  // The 500 × 135 px main board and 140 × 18 px tongue share the
  // component layout's scale. The connector points down into the tray.
  laminate(0,0,222,60)
  laminate(-25,-34,62,8)
  b.profile([[-111,-30],[-56,-30],[-56,-37],[-55,-38],[5,-38],[6,-37],[6,-30],
    [111,-30],[111,17],[98,30],[-98,30],[-111,17]])
  for (let i=0; i<20; i++) {
    const x=-53.5+3*i
    finger(x,-33,2.15,9)
    const dest=x+(i-10)*.56
    track(x,-29,x,-27.5,dest,-22.5,dest,-19.5)
  }

  // Component centers in PA4TIM's front-on photograph. The board is
  // inverted here because its fingers point down into the chassis.
  const pitch=222/500
  const X=u=>(285-u)*pitch, Y=v=>(v-112.5)*pitch
  function foil(...pairs) {
    track(...pairs.map((v,i)=>i%2?Y(v):X(v)))
  }
  for (const y of [52,57,62]) {
    foil(71,y,135,y,140,y-4,162,y-4,170,y+4,216,y+4,222,y,262,y)
  }
  foil(48,123,48,144,61,144,65,136,80,136,86,129,116,129,122,133,151,133,160,143)
  foil(70,60,70,76,80,76,86,82,117,82,128,93,179,93,187,85,226,85,235,78,266,78)
  foil(82,81,82,115,107,115,114,107,155,107,166,115,185,115,191,109,237,109)
  foil(112,171,113,151,136,151,144,143,160,143,176,129,217,129,222,135,242,135)
  foil(188,170,188,148,205,148,214,155,229,155,241,146,275,146,297,123,336,123)
  foil(275,87,292,87,303,99,333,99,340,94,363,94,377,80,427,80,438,90,503,90)
  foil(330,100,344,116,371,116,378,102,383,102,395,117,472,117,481,124,501,124)
  foil(389,148,405,129,445,129,459,139,473,139,487,124,503,124,503,91)
  foil(390,60,412,59,425,73,477,73,487,64,514,64,520,58,522,51)
  foil(262,61,276,78,321,78,333,90,361,90,364,67,395,67)
  for(const [v,centers] of [
    [50,[417,431,445,459,474,488,503,516,528]],
    [77,[99,115,128,172,186,250,264]],
    [101,[267,282,297,311,326,342,355]],
    [116,[400,415,429,443,459,471,504,516,528]],
    [142,[97,165,180,239,253,271,287,301,317,333,349]]
  ]) for (const u of centers) can(X(u),Y(v),1.52)
  for (const [u,v] of [[50,141],[78,141],[114,161],[139,161],[193,161],[219,161],[320,161],[380,161]]) {
    can(X(u),Y(v),3.44,silver)
  }

  // Dense, separate axial banks. Gaps in each bank leave room for the
  // dipped capacitors and the two clusters of metal-can transistors.
  const paint = ['102A','472A','332A','151A','221A','562A','103A','222A']
  function bank(v,start,count,pitch,pattern) {
    for(let i=0;i<count;i++) {
      // Leave the two positions occupied by dipped capacitors vacant.
      if((v===162 && start===332 && i===3) || (v===122 && start===101 && i===6)) continue
      const x=X(start+pitch*i), y=Y(v)
      const type=pattern[i%pattern.length]
      if (type==='d'||type==='g') b.diode(x,y,'y',3.4,.64,6,type==='d'?black:b.glaze)
      else b.resistor(x,y,paint[(i+v+start)%paint.length],'y',3.95,.78,
        type==='b'?b.brown:type==='m'?b.green:b.sand,6.23)
      if (i%4===0) track(x,y-3,x-1.5,y-4.4,x-4,y-4.4)
    }
  }
  for (const args of [
    [56,77,12,5.7,'sbdbgm'],[56,181,5,5.4,'sbd'],[56,235,6,5.5,'bdg'],
    [62,277,17,5.7,'bdbsg'],[68,397,24,5.43,'gbbdsbd'],
    [87,53,4,6.1,'dbsg'],[96,88,14,5.7,'gdbs'],[96,165,6,5.7,'gdms'],
    [96,206,4,5.7,'bsdd'],[96,238,4,5.9,'sdbg'],
    [83,274,16,5.8,'bdbsg'],[91,396,16,5.4,'bsdg'],[92,490,7,5.8,'dgbddsb'],
    [122,101,11,5.9,'bbsmdg'],[122,174,10,5.9,'gdbbsg'],[122,235,20,5.8,'bsgddm'],
    [136,356,14,5.8,'bgddbs'],[136,447,4,5.6,'sbbd'],
    [162,68,6,5.8,'dbss'],[163,153,5,5.6,'sbddm'],[163,239,12,5.6,'gdbss'],
    [162,332,6,5.3,'bbdg'],[162,400,19,5.6,'dggbsms']
  ]) bank(...args)
  for (const [u,v] of [[158,53],[175,53],[232,54],[76,95],[155,96],[199,96],
    [232,96],[58,117],[137,118],[348,162],[398,138],[440,138],[515,94]]) {
    axial(X(u),Y(v),b.oxide,6,1.15,'y',false,8.35)
  }
  for (const [u,v] of [[472,139],[485,138],[485,111]]) {
    axial(X(u),Y(v),b.oxide,6.9,1.92,'y',false,9)
  }
  for(const u of [503,516]) axial(X(u),Y(143),b.enamel,10.18,2.2,'y',false,14.1)
  axial(X(374),Y(96),silver,14.6,2.88,'y',false,18.1)
  label(card,'MADE IN U.S.A.',12,1.53,103,-28.4,.16,'#fae4a3')
  for (const [x,y] of [[-106,10],[93,12.5]]) {
    pin(silver,x,y,.12,1.8,.24)
    pin(black,x,y,.28,.98,.14)
  }

  const drive = group(card,'Card transport',-160,2,31)
  const dark = material(0x343537)
  const ivory = material(0xe1d9b6)
  const shaft = (mat,x,z,r,w) => {
    cylinder(drive,mat,r,w,x,0,z,24).rotation.z=Math.PI/2
  }
  // Aluminium motor housing, clamping band and drive cam.
  shaft(steel,0,13,17.5,33)
  for (const x of [-16,16]) {
    shaft(silver,x,13,18,2)
    shaft(dark,x*.92,13,17.59,.41)
  }
  for (const x of [-13,-12.6,3.4,13,13.5]) shaft(silver,x,13,17.61,.22)
  shaft(steel,18,13,17,3)
  shaft(dark,-19,13,9,5)
  shaft(silver,-24,13,3,6)
  shaft(black,21.5,13,9.1,3)
  shaft(b.foil,23,13,7.6,1)
  shaft(black,24.5,13,3.1,2)
  for (const x of [-11,9]) {
    pin(black,x-160,6.7,60.6,1.45,.9)
    pin(b.foil,x-160,6.7,61,.84,.87)
  }
  for (const x of [-28,27]) {
    box(drive,steel,3,37,55,x,2.5,-4,.65)
    for(const z of [-25,18]) cylinder(drive,silver,2.4,1.6,x,21,z)
    for (const dy of [-11.4,13.5]) {
      const lug = group(drive,'Motor end support',x,dy,16)
      box(lug,steel,6.5,7,29,0,0,0,.7)
      cylinder(lug,silver,2.46,1,0,0,14.8,16).rotation.x=Math.PI/2
      box(lug,black,.51,3.55,.21,0,0,15.37).rotation.z=x
      box(lug,ivory,3,2,2,1,2,14)
    }
  }
  box(drive,steel,60,35,4,0,1,-6,.6)
  box(drive,dark,51,33,2,0,0,-9)
  box(drive,steel,58,37,5,0,2,-15,.6)
  for (const x of [-18,18]) {
    cylinder(drive,ivory,3.2,9,x,11,-11,16)
    box(drive,silver,6,6,14,x,16,-13)
  }
  box(drive,black,51,3,8,0,20,-11)
  for (const z of [-16,-5]) box(drive,steel,58.4,2,2,0,21,z)
  box(card,dark,12,8,4,-126,-11,-2,.6)
  for (const x of [-120,-149,-186]) {
    block(black,x,0,-3.89,4.2,1.9,.33)
    for (const y of [-18,18]) pin(silver,x,y,-3.22,2.18,1.8)
  }
  // The two terminals on the motor shell feed a short braided pair.
  const cable = (mat,path,r) => mesh(card,new THREE.TubeGeometry(
    new THREE.CatmullRomCurve3(path),path.length*4,r,6),mat)
  for (const [side,mat] of [red,ivory].entries()) {
    const twist = new THREE.CatmullRomCurve3([
      [-151,6,61],[-151,11,64],[-154,14,65],[-166,13,66],[-184,13,65],
      [-192,10,57],[-192,9,25],[-185,7,10],[-178,4,6]
    ].map(p=>new THREE.Vector3(...p)))
    const path = twist.getPoints(64)
    if (side) {
      path.splice(0,18,new THREE.Vector3(-171,6.7,61),new THREE.Vector3(-171,11,64))
    }
    for (let j=1;j<path.length;j++) {
      const angle=side*Math.PI+j*.95
      path[j].y+=.67*Math.cos(angle)
      path[j].z+=.67*Math.sin(angle)
    }
    cable(mat,path,.62)
  }
  for (const [i,mat] of [ivory,black,b.brown].entries()) {
    const path=[[-136,16,6],[-128,20,24],[-128,20,55],[-128,14.5,62],
      [-130,9,64],[-130,-8,63],[-133,-10,62]]
    cable(mat,path.map(([x,y,z])=>new THREE.Vector3(x+i*1.3,y,z-i)),.58)
  }
  // Short wires terminate at the motor and feedthrough on the plate.
  for (const [i,mat] of [ivory,black,red].entries()) {
    const path = [[-128,-11,-4],[-133,0,9],[-134,20,23],[-150,22,37],[-172,20,39],[-174,13,45]]
      .map(([x,y,z]) => new THREE.Vector3(x+i*1.8,y,z+i*2))
    mesh(card,new THREE.TubeGeometry(new THREE.CatmullRomCurve3(path),22,.84,6),mat)
  }
  b.finish()
}
