import * as THREE from 'three'
import { group, material, box, texture } from './parts.js'
import { LogicCard } from './logic.js'
import { branchFoil, decoderFoil, driverFoil } from './interconnect.js'
import { senseFoil } from './sense.js'

// Component centres and copper routes use PA4TIM's close-ups (see photos.js).
// Each sideboard plugs into two tiers of sockets. B8 was photographed inverted.
const V = THREE.Vector3
class InterfaceCard extends LogicCard {
  constructor(frame,id,title,description,face,pos,rect,width,height) {
    super(frame,id,0,title,description)
    const [x,y,w,h] = rect
    this.rect = rect
    this.tint = id==='B11' ? '#87bd7ac7' : id==='B9'||id==='B8' ? '#8c8d7d47' : '#342a269c'
    this.width = width
    this.height = height
    this.pitch = width/w
    this.outline = [[x,y],[x+w,y],[x+w,y+h],[x,y+h]]
    this.part.position.set(...pos)
    this.part.scale.set(1,1,1)
    this.part.rotation.set(0,0,0)
    const sign = face.startsWith('+') ? 1 : -1
    if (face.endsWith('Y')) this.part.rotation.x = -sign*Math.PI/2
    else this.part.rotation.y = sign*Math.PI/2
    this.part.userData.card = {id,title,description,face}
  }
  point(x,y,z=0) {
    const [a,b,w,h] = this.rect
    return new V((x-a)*this.width/w,(1-(y-b)/h)*this.height,z)
  }
  // Route widths, like the footprints, are measured in source pixels.
  route(points,width=1.95,side=0) {
    super.route(points,Math.abs(this.pitch)*width/.35,side)
  }
  block(mat,x,y,z,w,h,d) {
    this.put(this.cube,mat,this.point(x,y,z),new V(w,h,d))
  }
  hole(x,y) {
    this.face(this.gold,this.point(x,y,.86),2.35,.17)
    this.face(this.dark,this.point(x,y,.97),1.64,.15)
    this.face(this.solder,this.point(x,y,-.89),2.3,.19)
    this.face(this.dark,this.point(x,y,-1),1.64,.15)
  }
  socket(a,b,y) {
    const count=20, step=(b-a)/count
    const w = Math.abs(b-a)*.35
    this.block(this.steel,(a+b)/2,y,2.4,w,8.35,3.2)
    this.block(this.dark,(a+b)/2,y,4.08,w-.8,6.5,.4)
    this.block(this.silver,(a+b)/2,y,5.42,w+.5,1.1,3.2)
    for(let i=0;i<count;i++) {
      const x = a+(i+.5)*step
      for (const sign of [-1,1]) {
        const v = y+sign*4.9
        this.block(this.steel,x,v+sign*4.7,5.7,3.73,.67,3.2)
        this.block(this.steel,x-step*.5,v,5.69,.57,3.45,3.34)
        this.block(this.gold,x,v-sign*.8,5.54,1.7,1.67,3.18)
        this.block(this.silver,x,v+sign*1.7,5.02,1.62,.33,2.28)
        this.pin(x,v)
      }
    }
  }
}

function sideboards(frame) {
  const b9 = new InterfaceCard(frame,'B9','Branch and error logic',
    'This sideboard selects branches in the control sequence. A flip-flop holds the computation error indication until reset.',
    '+X',[-178,34,53],[24,17,759,211],262,74)
  b9.part.scale.y = 46/74
  b9.part.userData.card.expandY = 74/46
  b9.outline=[[24,224],[42,17],[579,17],[583,20],[583,42],[615,42],[615,19],
    [622,17],[721,17],[725,42],[756,42],[783,228],[24,228]]
  for(const [a,b] of [[30,258],[268,505],[545,773]]) {
    b9.socket(a,b,151)
    b9.socket(a-4,b+4,201)
  }
  b9.hole(46,119)
  b9.hole(400,119)
  b9.hole(750,122)
  for (const x of [64,96,123,153,183,210,239,268,298,328,360,420,492,540]) {
    b9.can(x,71)
  }
  for (const x of [67,80,108,122,136,160,178,193,220,233,248,264,278,292,305,320,334,348,362,375,388,402,416,430,445,459,472,485,498,513,528]) {
    b9.axial(x,45,0,30,x%3?1:0)
  }
  for(let i=0;i<23;i++) b9.axial(75+14*i,116,0,31,i%5===0?0:1)
  for (const x of [589,614]) b9.axial(x,105,0,44,3)
  branchFoil(b9)
  b9.labels.push(['09100-66509   REV A',692,84,2.2],['MADE IN U.S.A.',553,28,1.92])
  b9.finish()

  const b8 = new InterfaceCard(frame,'B8','Instruction decoder',
    'The right sideboard decodes even-numbered outputs from the program ROM and receives the mains timing signal.',
    '-X',[178,34,-209],[774,226,-764,-226],262,77)
  b8.part.scale.y=46/77
  b8.part.userData.card.expandY=77/46
  b8.outline=[[12,214],[30,1],[758,4],[776,198],[749,198],[744,226],[622,226],
    [616,199],[582,199],[579,222],[16,220]]
  for(const [a,b] of [[34,240],[260,478],[530,765]]) {
    if(a<500) b8.socket(a,b,14)
    b8.socket(a-6,b,62)
  }
  for(const x of [36,385,755]) b8.hole(x,111)
  for(const x of [56,73,90,113,133,150,176,194,213,239,258,277,312,331,349,412,430,449,489,509,529,553,574,593,624,640,660]) {
    b8.can(x,114,b8.silver)
  }
  for(const x of [70,100,129,199,256,281,307,367,397]) b8.can(x,197)
  for (const [x,n,pitch] of [[37,20,8.5],[211,13,8],[320,6,9],[380,15,10],[552,3,7],[584,9,8.4]]) {
    for(let i=0;i<n;i++) b8.axial(x+i*pitch,158,0,25,i%7?1:0)
  }
  for(const x of [26,154]) b8.axial(x,193,0,25,3)
  for(const x of [41,52,165,176,219,229,241,329,340,348,455]) b8.axial(x,197,0,24,1)
  b8.face(b8.tan,b8.point(481,201,2.4),6,3.3)
  b8.axial(534,190,0,44,0)
  decoderFoil(b8)
  b8.labels.push(['09100-66508   REV C',689,30,2.22],['MADE IN U.S.A.',602,30,2])
  for(let i=0;i<12;i++) b8.labels.push(['Q'+(i+1),57+i*53,100,1.74])
  b8.finish()
}

// The four boards in the program memory stack share the same photographic
// datum. The sockets on 13 and 14 connect to the left and right sideboards.
function programMemory(frame) {
  const driver = new InterfaceCard(frame,'B12','Program ROM drivers',
    'The decoder selects a drive line for the requested ROM address. Its pulse lets the two amplifier cards read that word.',
    '-Y',[-175,39,-207],[30,15,725,245],350,118)
  driver.outline=[[31,229],[36,63],[65,63],[65,51],[380,49],[398,18],[594,19],[594,56],[667,56],[668,20],[748,22],
    [751,253],[581,253],[572,245],[216,245],[208,253],[33,252]]
  driver.part.scale.set(1,.55,.9)
  driver.part.userData.card.expandZ=1/.55
  driverFoil(driver)
  driver.labels.push(['09100-66572    REV D',200,92,2.35,Math.PI],['hp',219,104,3,Math.PI])
  for(const [x,y] of [[55,249],[201,246],[610,246],[742,246],[410,24],[680,29]]) driver.hole(x,y)
  for(const [x,y,n] of [[102,156,23],[552,154,13],[239,71,15],[460,105,16],[237,91,16],[109,112,13],[498,70,9]]) {
    for(let j=0;j<n;j++) driver.axial(x+j*8.1,y,0,22,j%5===0?1:0)
  }
  for(const x of [265,422]) {
    for(let i=0;i<16;i++) {
      const u=x+7.8*i
      driver.axial(u,152,0,32,0)
      driver.axial(u,184,0,29,1)
      driver.pin(u+(x===265?4:-4),216)
    }
  }
  for(const [x,y,n,gap] of [[250,98,4,16],[246,119,3,17],[355,117,6,19],
    [429,120,6,16],[540,122,2,18],[123,180,8,15],[519,181,7,18],[639,181,3,20],
    [137,204,2,22],[632,124,4,22],[576,91,3,18],[570,197,3,15]]) {
    for(let i=0;i<n;i++) driver.can(x+i*gap,y,i%4===2?driver.silver:null)
  }
  driver.finish()

  for(const side of [-1,1]) {
    const odd = side < 0
    const b = new InterfaceCard(frame, odd?'B13':'B14',odd?'Odd ROM sense amplifiers':'Even ROM sense amplifiers',
      odd ? 'These circuits amplify the 32 odd-numbered bits of each ROM word. Some bits select the next address or control a branch.'
          : 'These circuits amplify the 32 even-numbered bits of each ROM word. Their outputs feed the decoder on the right sideboard.',
      '-Y',[odd?-175:82,39,-140],[0,0,198,470],93,221)
    b.part.scale.set(1,.87,.89)
    b.part.userData.card.expandZ = 1/.87
    const x = u => odd ? u : 198-u
    b.outline = [[19,2],[194,2],[194,470],[18,470],[18,366],[1,366],[1,201],
      [17,201],[17,179],[1,179],[1,10],[19,10]].map(([u,y]) => [x(u),y])
    senseFoil(b,x)
    for(const y of [14,452]) {
      b.axial(x(62),y,38,0,3)
      b.axial(x(105),y,35,0,3)
      b.hole(x(157),y)
    }
    for(let i=0;i<32;i++) {
      const y=33+12.7*i+(i>=16?9:0)
      // Paired transistor rows with separate input and output resistors.
      b.can(x(46+(i%2)*9),y,b.silver)
      b.can(x(97+(i%2)*9),y,b.silver)
      b.can(x(126),y,i%2?b.cream:b.dark)
      b.axial(x(76),y,25,0,1)
      b.axial(x(147),y,20,0,i%2?0:1)
      b.axial(x(29),y,17,0,1)
      const q = b.point(x(169),y,3.25)
      b.put(b.ball,b.tan,q,new V(4.1,2.45,2.4))
      b.wire(b.silver,.26,b.point(x(158),y,1.5),b.point(x(179),y,1.5))
      b.pin(x(162),y)
      b.pin(x(178),y)
      if(i%4===0) b.labels.push([String(i*2+(odd?1:0)),x(181),y+4,1.8])
    }
    b.labels.push([odd?'09100-66513':'09100-66514',x(91),464,2.4])
    b.finish()
  }

  const rom = new InterfaceCard(frame,'B11','Printed-circuit program ROM',
    'The pattern of conductors inside this multilayer board permanently encodes 512 words of 64 bits. Pulses in the tracks induce a signal in the sense lines.',
    '-Y',[-82,39,-140],[0,0,365,535],164,240)
  rom.part.scale.y=.81
  rom.part.userData.card.expandZ=1/.81
  rom.outline=[[5,1],[361,1],[365,534],[0,534]]
  // On the exposed face the 32 x 16 field ends in a dark contact plate.
  rom.block(rom.ceramic,181,465,1.05,131,54,.42)
  for(let j=0;j<16;j++) for(let i=0;i<32;i++) {
    const x=44+i*8.9, y=411+j*7.54
    rom.face(rom.gold,rom.point(x,y,1.4),.7,.44)
    rom.face(rom.solder,rom.point(x,y,1.65),.42,.11)
  }
  // The lime-green insulating cover hides the conductor stack. Only the
  // staggered terminal rows are visible through the ends of the cover.
  for(const x of [18,344]) {
    for(const y of [36,450,512]) rom.hole(x,y)
    rom.block(rom.steel,x,244,1.08,9,121,.34)
    for(let i=0;i<32;i++) rom.face(rom.solder,rom.point(x,115+i*8.2,1.4),.95,.54)
  }
  for(let i=0;i<32;i++) {
    const u=41+i*9.11
    rom.face(rom.copper,rom.point(u,106,1.03),1.5,.58)
    rom.face(rom.solder,rom.point(u,106,1.42),.81,.31)
    rom.labels.push([String(i),u,405,1.9,Math.PI])
    if(i%2) continue
    for(let j=0;j<10;j++) {
      const x=u+(j%4<2?-1.55:5.8)
      const y=23+j*7.89
      rom.face(rom.copper,rom.point(x,y,1),1.48,.55)
      rom.face(rom.solder,rom.point(x,y,1.32),.83,.34)
    }
  }
  for(let i=0;i<16;i++) rom.labels.push([String(i*2).padStart(2,'0'),47+i*18,19,2.65,Math.PI])
  rom.labels.push(['09100-66576',307,11,2.5,Math.PI])
  rom.block(rom.gold,182,266,-1.04,158,226,.43)
  for(let i=0;i<2;i++) {
    const y=i?446:66
    rom.block(rom.dark,182,y,-1.33,133,41,.24)
    for(let j=0;j<32;j++) for(let k=0;k<8;k++) {
      rom.face(rom.copper,rom.point(45+j*8.78,y-37+k*10.36,-1.64),1,.43)
    }
  }
  rom.finish()
}

// Unlike the upright boards, B6 has most of its interconnects on inner
// layers. The visible rows alternate glass signal diodes and carbon resistors.
function motherboard(frame) {
  const gate = group(frame,'B6 Diode logic motherboard',0,41.5,-76)
  gate.userData.card = {id:'B6',title:'Diode logic motherboard',face:'+Y',
    description:'Rows of diodes combine signals from the plug-in cards into logic gates. They drive the registers and help choose the next control step.'}
  const batch = new Map()
  const place = (geo,mat,x,y,z,w,h,d,axis) => {
    if (!batch.has(mat)) batch.set(mat,new Map())
    const shapes=batch.get(mat)
    if (!shapes.has(geo)) shapes.set(geo,[])
    shapes.get(geo).push(new THREE.Matrix4().compose(new V(x,y,z),axis,new V(w,h,d)))
  }
  const chrome=material(0xd4cec3,.25,.71)
  const black=material(0x211f1e,.43)
  const yellow=material(0xd28f33,.37)
  const gold=material(0xe5bc61,.31,.63)
  const glass=material(0x8d391b,.18,.24)
  const charcoal=material(0x4b3023,.42)
  const enamel=material(0x166360,.46)
  const rod=new THREE.CylinderGeometry(1,1,1,6)
  const joint=new THREE.CylinderGeometry(.32,1,1,6)
  const cube=new THREE.BoxGeometry()
  const across=new THREE.Quaternion().setFromAxisAngle(new V(0,0,1),Math.PI/2)
  const up=new THREE.Quaternion()
  const surface=material(0xffffff,.47,.26)
  // Diffuse oxidation on the soldered matrix, with contact shadows and
  // plated through-holes on both faces of the multilayer board.
  const columns=[-103,-87,-71,-55,-39,-23,-7,9,83,99,115,131,147]
  const resistive = [1,3,9,11]
  surface.map=texture(1424,1064,ctx=>{
    ctx.scale(4,4)
    ctx.fillStyle='#392e29'
    ctx.fillRect(0,0,356,266)
    let state=9100
    for(let i=0;i<89000;i++){
      state = Math.imul(state,1664525)+1013904223|0
      ctx.fillStyle=state<0?'#34231d23':'#c5934d1c'
      ctx.fillRect((state&65535)/185,(state>>>16)/247,.85,.25)
    }
    ctx.translate(178,133)
    // Only the narrow longitudinal buses are visible in the close-up
    // 9100multilayerPCB. The cross connections are within the stack.
    for(const [i,x] of columns.entries()) {
      for (const offset of (resistive.includes(i)?[-2,2]:[-3.6,-2.21,2.21])) {
        ctx.fillStyle='#b8864f87'
        ctx.fillRect(x+offset,-122,.56,245)
      }
    }
    for (const x of columns) for(let j=0;j<82;j++){
      const z=j*3-121
      ctx.fillStyle='#2011116c'
      ctx.fillRect(x-3.6,z-.86,7.65,2.31)
      for(const dx of [-6,6]){
        ctx.fillStyle='#dfb661'
        ctx.beginPath()
        ctx.arc(x+dx,z,.99,0,Math.PI*2)
        ctx.fill()
      }
    }
    ctx.fillStyle='#eed595'
    ctx.font='bold 2.6px monospace'
    ctx.rotate(Math.PI/2)
    ctx.fillText('A6     09100–66556     MADE IN U.S.A.',-37,-74)
    ctx.fillText('HEWLETT • PACKARD',-12,170)
  })
  box(gate,surface,356,1.4,266,0,0,0)
  for(const [i,x] of columns.entries()) for(let j=0;j<82;j++) {
    const z=j*3-121
    const R=resistive.includes(i)
    if ((i===3 && (j===4||j===5)) || (i===12 && j===81)) continue
    place(rod,chrome,x,1.84,z,.23,12,.23,across)
    place(rod,R?charcoal:glass,x,1.84,z,R?.97:.77,R?6.8:4.15,R?.97:.77,across)
    place(rod,R?yellow:black,x+(R?1.54:-1.13),1.84,z,R?1:.8,.62,R?1:.8,across)
    if(R) place(rod,black,x-1.7,1.84,z,1.01,.54,1.01,across)
    for(const sign of [-1,1]) {
      const dx=x+sign*6
      place(rod,chrome,dx,.74,z,.23,2.63,.23,up)
      place(joint,chrome,dx,1,z,.8,.52,.8,up)
      place(joint,chrome,dx,-1,z,.83,.56,.83,up)
      place(rod,chrome,x+sign*(R?3:2),1.84,z,R?.99:.8,.54,R?.99:.8,across)
    }
  }
  // The retaining strips surround the first four 44-way sockets.
  // They sit on B6, inside the two cage frames.
  const strip=material(0xd1cbb5,.38,.44)
  const stud=material(0x837355,.35,.61)
  for(const x of [-136,30]){
    const w=x<0?43:36
    box(gate,strip,w,1.5,257,x,1.5,-4,.22)
    for(const z of [-19,-8,3,14]) {
      place(rod,stud,x,2.3,z,3.68,.18,3.68,up)
      place(rod,black,x,2.42,z,3.24,.13,3.24,up)
    }
    for (const u of x<0?[-146,-126]:[22,38]) for (const z of [-109,-27,28,110]) {
      place(rod,stud,u,2.73,z,2.86,.98,2.86,up)
      place(rod,chrome,u,3.56,z,1.94,.66,1.94,up)
      place(cube,black,u,3.91,z,2.9,.14,.46,up)
    }
  }
  for(const x of [-146,-126,22,38,56]) for(const z of [-144,-7]) {
    box(gate,enamel,9,7,76,x,3.8,z+76,.62)
    box(gate,black,2.1,.82,70,x,7,z+76)
    for(const sign of [-1,1]) {
      for(let i=0;i<22;i++){
        const dx=x+sign*2.21,dz=z+43+i*3.14
        place(cube,black,dx,7.3,dz,2,.22,2.57,up)
        place(cube,gold,dx,7.51,dz,1.33,.31,1.59,up)
        place(cube,gold,dx+sign*.46,7.77,dz,.36,.26,1.74,up)
        place(joint,chrome,dx,-1,dz,.87,.72,.87,up)
      }
    }
  }
  for(const [mat,shapes] of batch) for(const [geometry,matrices] of shapes) {
    const parts = new THREE.InstancedMesh(geometry,mat,matrices.length)
    matrices.forEach((matrix,i) => parts.setMatrixAt(i,matrix))
    parts.castShadow = parts.receiveShadow = true
    gate.add(parts)
  }
}

export function addBackplane(frame) {
  sideboards(frame)
  programMemory(frame)
  motherboard(frame)
}
