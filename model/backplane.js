import * as THREE from 'three'
import { deckY, deckZ, romY } from './rack.js'
import { material } from './parts.js'
import { populateROM } from './program-rom.js'
import { motherboard } from './diode-matrix.js'
import { LogicCard } from './logic.js'
import { branchFoil, decoderFoil, driverFoil } from './interconnect.js'
import { senseFoil } from './sense.js'

// Component centres and copper routes use PA4TIM's close-ups (see photos.js).
// Each sideboard plugs into two tiers of sockets. B8 was photographed inverted.
const V = THREE.Vector3
const across = new THREE.Quaternion().setFromAxisAngle(new V(0,0,1),Math.PI/2)
class InterfaceCard extends LogicCard {
  constructor(frame,id,title,description,face,pos,rect,width,height) {
    super(frame,id,0,title,description)
    const [x,y,w,h] = rect
    this.rect = rect
    this.tint = id==='B9'||id==='B8' ? '#8c8d7d47' : '#342a269c'
    this.width = width
    this.height = height
    this.pitch = width/w
    this.outline = [[x,y],[x+w,y],[x+w,y+h],[x,y+h]]
    this.part.position.set(...pos)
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
  // Through-bores cut both faces. A flared metal eyelet lines the bore.
  hole(x,y,r=1.54) {
    const p=this.point(x,y)
    this.holes.push([p.x,p.y,r])
    this.eyelet ??= new THREE.LatheGeometry([
      [.94,-.96],[1.24,-.96],[1.38,-.89],[1.4,-.78],[1.0,-.78],[1.0,.78],
      [1.4,.78],[1.38,.89],[1.24,.96],[.94,.96],[.85,.82],[.85,-.82],[.94,-.96]
    ].map(([w,h])=>new THREE.Vector2(w,h)),18)
    this.put(this.eyelet,this.gold,p,new V(r,1,r),this.axle)
  }
  // End coordinates are the first and last contact centres in the photo.
  // Each comb has eighteen openings, plus a solid cheek at each end.
  socket(a,b,level) {
    const count=18, step=(b-a)/(count-1)
    const pitch=Math.abs(step*this.pitch), w=pitch*(count+2.7)
    // Register the contact rows and the same artwork drills to the two
    // actual motherboard heights. The ROM tongues stop farther inboard.
    const [,top,,span]=this.rect
    const y=top+span*(1-(level-this.part.position.y)/this.height)
    const d=level===romY ? 3.5 : 0
    this.block(this.steel,(a+b)/2,y,2.31+d/2,w,8.13,3+d)
    this.block(this.dark,(a+b)/2,y,3.97+d,w-.4,6.88,.35)
    this.block(this.silver,(a+b)/2,y,4.34+d,w+.24,.76,.36)
    this.shadows.push([(a+b)/2,y,w*.5,4.05,true])
    for (const sign of [-1,1]) {
      const v=y+sign*5.2
      this.block(this.steel,(a+b)/2,y+sign*10.64,5.64+d,w+.28,.81,3.27)
      for(const end of [a-step*1.21,b+step*1.21]) {
        this.block(this.steel,end,v+sign*1.4,5.55+d,pitch*1.24,2.55,3.22)
      }
      for(let i=0;i<=count;i++) {
        this.block(this.steel,a+(i-.5)*step,v+sign*1.4,5.55+d,.53,2.5,3.22)
        if(i===count) break
        const x=a+i*step
        this.block(this.dark,x,v,4.33+d,pitch-.65,2.44,.38)
        // Paired contacts turn over the shoulder of the insulating comb.
        this.block(this.gold,x,v-sign*1.93,5.55+d,pitch*.41,.42,2.63)
        this.block(this.gold,x,v+sign*1.26,5.29+d,pitch*.39,.4,2.25)
        const spring=this.point(x,v-sign*1.56,6.77+d)
        this.put(this.cylinder,this.gold,spring,new V(.385,pitch*.43,.385),across)
        this.block(this.silver,x,v+sign*1.08,6.54+d,pitch*.38,.48,.31)
        this.pin(x,v)
      }
    }
    // A copper run can address either row, including the row across
    // the slot. Use the same pitch as the contacts and their drilled pins.
    return (i,row) => [a+i*step,y+row*5.2]
  }
}

function sideboards(frame) {
  // Short glass diodes use the same two drills as the vertical resistors.
  const glass=material(0xbb4e22,.18,.2)
  const flip=new THREE.Quaternion().setFromAxisAngle(new V(0,0,1),Math.PI)
  function diode(b,x,y,h) {
    const centre=b.point(x,y,2.1)
    b.put(b.resistor,glass,centre,new V(.63,3.45,.63))
    b.shadows.push([x,y,.78,1.95])
    for(const sign of [-1,1]) {
      const v=y+sign*h*.5
      const end=b.point(x,v,2.1)
      const dy=Math.sign(end.y-centre.y)
      b.put(b.cylinder,sign===1?b.dark:b.gold,centre.clone().add(new V(0,dy*1.01,0)),
        new V(.65,.47,.65))
      b.wire(b.silver,.18,centre,end.clone().add(new V(0,-dy*.63,0)))
      b.put(b.bend,b.silver,end,undefined,dy<0?flip:undefined)
      b.pin(x,v,1.53)
    }
  }

  const b9 = new InterfaceCard(frame,'B9','Branch and error logic',
    'This sideboard selects branches in the control sequence. A flip-flop holds the computation error indication until reset.',
    '+X',[-183,deckY-26.8,deckZ+131],[24,17,759,211],262,74)
  b9.outline=[[24,224],[44,17],[579,17],[583,20],[583,42],[615,42],[615,22],
    [622,19],[721,19],[725,42],[756,42],[783,228],[24,228]]
  const branchSockets = [b9.socket(52,240,deckY), b9.socket(288,480,deckY),
    b9.socket(563,754,deckY), b9.socket(45,241,romY), b9.socket(286,482,romY),
    b9.socket(567,760,romY)]
  b9.hole(46,119)
  b9.hole(400,119)
  b9.hole(750,122)
  for(const x of [67,96,125,154,183,212,241,269,298,327,361,420,492,540]) {
    b9.can(x,74,x>=490?b9.red:b9.orange,[[x+7,77],[x+1,82],[x-6,69]])
  }
  // The glass diodes are noticeably slimmer than the carbon resistors.
  for(const x of [68,81,107,122,136,162,178,193,221,234,248,264,278,293,307,
    321,334,348,362,375,389,403,417,431,445,458,472,486,499,513,527]) {
    const slim=[107,162,221,264,278,321,348,362,375,389,431,458,472,513].includes(x)
    if(slim) diode(b9,x,44.5,27)
    else b9.axial(x,44.5,0,27,1)
  }
  for(const x of [76,90,103,117,132,145,158,173,187,201,215,229,243,257,270,
    284,298,313,326,340,354,367,379]) {
    if([103,117,158,173,215,229,270,284,326,340].includes(x)) diode(b9,x,115,28)
    else b9.axial(x,115,0,28,1)
  }
  for(const x of [589,614]) b9.axial(x,106,0,46,3)
  b9.axial(637,116,0,26,1)
  branchFoil(b9,branchSockets)
  b9.labels.push(['09100-66509   REV A',663,84,2.2],['MADE IN U.S.A.',528,27,1.92])
  b9.finish()

  const b8 = new InterfaceCard(frame,'B8','Instruction decoder',
    'The right sideboard decodes even-numbered outputs from the program ROM and receives the mains timing signal.',
    '-X',[183,deckY-21.2,deckZ-131],[774,226,-764,-226],262,77)
  b8.outline=[[12,214],[30,1],[758,4],[776,198],[749,198],[744,226],[622,226],
    [616,199],[582,199],[579,222],[16,220]]
  const decoderSockets = [b8.socket(49,228,romY), b8.socket(273,463,romY),
    b8.socket(41,225,deckY), b8.socket(270,463,deckY), b8.socket(549,747,deckY)]
  for(const x of [36,385,755]) b8.hole(x,111)
  const transistors=[56,73,90,113,133,150,176,194,213,239,258,277,312,331,349,
    412,430,449,489,509,529,553,574,593,624,640,660]
  for(const x of transistors) {
    b8.can(x,115,b8.silver,[[x+7,112],[x,122],[x-6,118]])
  }
  for(const x of [70,100,129,199,256,281,307,367,397]) {
    b8.can(x,196,b8.orange,[[x+7,193],[x,202],[x-6,197]])
  }
  for(const x of [169,296,475,541,607]) diode(b8,x,110,30)
  for(const x of [37,45,54,63,71,80,89,97,106,114,122,131,140,148,156,165,174,
    182,190,199,208,217,225,233,241,249,258,266,275,284,293,303,312,321,330,339,
    348,358,368,378,388,398,409,420,431,441,451,462,471,480,490,499,509,520,
    549,558,567,586,595,605,615,624,633,642,653]) {
    const y=x<161?156:x<374?159:161
    if([45,71,114,217,293,409,595].includes(x)) diode(b8,x,y,28)
    else b8.axial(x,y,0,28,[358,388].includes(x)?3:1)
  }
  for(const x of [26,154,171]) b8.axial(x,194,0,32,3)
  for(const x of [40,49,57,163,180,216,227,236,325,337,350,454]) {
    const y=x<190?196:198
    b8.axial(x,y,0,30,1)
  }
  b8.axial(429,198,0,22,2)
  b8.face(b8.tan,b8.point(481,201,2.4),6,3.3)
  b8.put(b8.ball,b8.tan,b8.point(481,201,3.98),new V(6,6,1.26))
  for (const u of [465,497]) {
    b8.pin(u,183)
    b8.wire(b8.silver,.31,b8.point(u,183,.9),b8.point(481,201,2.1))
  }
  b8.put(b8.resistor,b8.oxide,b8.point(534,193,2.44),new V(1.45,12.3,1.45))
  b8.shadows.push([534,193,1.5,6.2])
  for(const sign of [-1,1]) {
    const y=193+sign*22
    b8.pin(534,y)
    const end=b8.point(534,y,2.44)
    b8.wire(b8.silver,.22,b8.point(534,193,2.44),end)
    b8.wire(b8.silver,.19,end,b8.point(534,y,1))
  }
  decoderFoil(b8,decoderSockets)
  b8.labels.push(['09100-66508   REV C',722,30,2.22],['MADE IN U.S.A.',610,30,2])
  for(const [i,u] of transistors.entries()) b8.labels.push(['Q'+(27-i),u+7,102,1.48])
  b8.finish()
}


// The four boards in the program memory stack share the same photographic
// datum. The sockets on 13 and 14 connect to the left and right sideboards.
function programMemory(frame) {
  // Component faces look up at B6. The long sense strips extend under
  // the keyboard. The drive end of B11 laps the inner edge of B12.
  const driver = new InterfaceCard(frame,'B12','Program ROM drivers',
    'The decoder selects a drive line for the requested ROM address. Its pulse lets the two amplifier cards read that word.',
    '+Y',[-175,romY,-103],[30,15,725,245],350,118)
  driver.outline=[[31,229],[34,65],[59,65],[59,51],[380,49],[398,18],[594,19],[594,56],[667,56],[668,20],[748,22],
    [751,253],[581,253],[572,245],[216,245],[208,253],[33,252]]
  driverFoil(driver)
  driver.labels.push(['09100-66572    REV D',200,92,2.35,Math.PI],['hp',219,104,3,Math.PI])
  for(const [x,y] of [[55,249],[201,246],[610,246],[742,246],[410,24],[680,29]]) driver.hole(x,y,y>=246?1.03:1.48)
  // The two driver banks are divided by the pair of long central
  // tracks. The end groups step around each individual TO-18 case.
  // The two short diode strings at the ends do not continue behind
  // the two central driver banks. Each bank has its own drill pitch.
  for(const [x,y,n,gap,span] of [[101,159,20,7.85,21],[550,160,21,7.85,21],
    [236,70,16,8.55,16],[462,102,8,7.52,17],[296,102,8,8.35,20],
    [109.5,118,15,8.25,19],[491,70,12,8.1,18],[564,130,4,8.65,19]]) {
    for(let j=0;j<n;j++) driver.axial(x+j*gap,y,0,span,j%5===0?1:0)
  }
  for(const x of [265,422]) {
    for(let i=0;i<16;i++) {
      const u=x+7.8*i
      driver.axial(u,152,0,32,1)
      // Bare hairpin links below the diode bodies. The short inclined
      // portion sits above the land at the end of each drive line.
      const v=u+(x===265 ? 4 : -4)
      const ends=[[u,168,1],[v,178,3.57],[v,193,3.57],[u,198,1]]
      for(let j=1;j<ends.length;j++) {
        driver.wire(driver.gold,.39,driver.point(...ends[j-1]),driver.point(...ends[j]))
      }
      driver.pin(u,198)
      driver.pin(v,216)
    }
  }
  const rust=material(0xbb5121,.27,.09)
  for(const [y,row] of [
    [99,[250,264]], [120,[250,267,284,300]],
    [117,[356,372,391,411,430]], [123,[451,467,482,505,519,541]],
    [93,[538,555,570,592]], [126,[622,640,669,691]],[105,[712]],
    [179,[127,158,191,219,246,258]],[189,[142,171,201,233]],
    [203,[137,152]],[181,[547,559,586,613,645,670]],
    [194,[568,599,632,661]]
  ]) {
    for(const [i,x] of row.entries()) {
      const sign=x>=400?-1:1
      const pins=[[x+sign*4.4,y+.3],[x-sign*2.8,y-4.1],[x-sign*3.2,y+4]]
      // Splay the upper lead just clear of the last diode in the row above.
      if(x===356 && y===117) pins[1]=[350,112.9]
      driver.can(x,y,i%5===3 ? driver.silver : i%2 ? driver.oxide : rust,pins)
    }
  }
  driver.put(driver.resistor,driver.ceramic,driver.point(685,103,3.46),new V(2.93,7.15,2.6))
  for(const y of [92,114]) {
    driver.pin(685,y)
    driver.wire(driver.silver,.33,driver.point(685,y,1),driver.point(685,y<103?97:109,3.46))
  }
  driver.finish()

  const lacquer=material(0x304321,.25,.18)
  const dipped=material(0xae6724,.29,.08)
  for(const side of [-1,1]) {
    const odd = side < 0
    const b = new InterfaceCard(frame, odd?'B13':'B14',odd?'Odd ROM sense amplifiers':'Even ROM sense amplifiers',
      odd ? 'These circuits amplify the 32 odd-numbered bits of each ROM word. Some bits select the next address or control a branch.'
          : 'These circuits amplify the 32 even-numbered bits of each ROM word. Their outputs feed the decoder on the right sideboard.',
      '+Y',[odd?-175:82,romY,119],[0,0,198,470],93,221)
    const x = u => odd ? u : 198-u
    b.outline = [[19,2],[194,2],[194,470],[18,470],[18,366],[1,366],[1,201],
      [17,201],[17,179],[1,179],[1,10],[19,10]].map(([u,y]) => [x(u),y])
    const rows=senseFoil(b,x,odd)
    for(const y of [14,452]) {
      b.axial(x(62),y,38,0,3)
      b.axial(x(105),y,35,0,3)
      b.hole(x(157),y)
    }
    const pins=points=>points.map(([u,v])=>[x(u),v])
    for(const [i,{y,first,second,a,c,d}] of rows.entries()) {
      // Each lead, pad and trace endpoint uses the same registered position.
      b.can(x(first),y,b.silver,pins(a))
      b.can(x(second),y,b.silver,pins(c))
      b.can(x(124),y,i%2?lacquer:b.dark,pins(d))
      b.axial(x(76),y,22,0,1)
      b.axial(x(140.5),y-2,13,0,i%2?0:1)
      b.axial(x(32),y,20,0,1)
      const q=b.point(x(165),y,3.2)
      b.put(b.ball,dipped,q,new V(4.13,2.48,2.31+.17*Math.sin(i*17)))
      for(const [u,v] of [[147,y-6],[157,y+2.8]]) {
        b.wire(b.silver,.26,b.point(x(u),v,1),q)
        b.pin(x(u),v)
      }
    }
    b.labels.push([odd?'09100-66513':'09100-66514',x(86),464,2.4])
    b.finish()
  }

  const rom = new InterfaceCard(frame,'B11','Printed-circuit program ROM',
    'The pattern of conductors inside this multilayer board permanently encodes 512 words of 64 bits. Pulses in the tracks induce a signal in the sense lines.',
    '+Y',[-82,26,125],[0,0,365,535],164,240)
  populateROM(rom)
  rom.finish()
}

export function addBackplane(frame) {
  sideboards(frame)
  programMemory(frame)
  motherboard(frame)
}
