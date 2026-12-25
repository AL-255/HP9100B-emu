import * as THREE from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { box, cylinder, group, material, mesh, texture } from './parts.js'

// Board numbers follow the 9100B factory interconnect drawing, sheet 1.
// HP services B2 and B5 as the same part and B3 and B4 as a matched pair.
// Layout references: pa4tim.nl/?p=3964, analogmiko.com/content/HP9100B_Repair/
// and homepage.cs.uiowa.edu/~jones/core/hp9100b/. Traces are illustrative.
export function addChassis(root) {
  const frame = group(root,'Logic chassis')
  const alloy = material(0xc1bfb0,.38,.53)
  const nickel = material(0xd4d1c2,.26,.64)
  const gold = material(0xe1ad50,.36,.52)
  const black = material(0x26252b,.62)
  const ivory = material(0xdcd6b8,.56)
  const teal = material(0x167d76,.43)
  const blue = material(0x244e91,.43)
  const amber = material(0xd26419,.34)
  const red = material(0x992e20,.39)
  const copper = material(0x823923,.32,.4)
  const brown = material(0x6c4326,.5)

  // Local XY is the component side. Small parts in a row share one mesh.
  // The cache is scoped to the open lid so it can all be released on close.
  const rows = new Map()
  function row(part,mat,type,x,y,z,w,h,d,n,pitch,dy=0) {
    const key = [type,w,h,d,n,pitch,dy].join()
    let geometry = rows.get(key)
    if (!geometry) {
      let primitive
      if (type === 'ring') {
        primitive = new THREE.TorusGeometry(2.5,1,6,10).rotateY(Math.PI/2)
      } else if (type === 'can') {
        primitive = new THREE.CylinderGeometry(w/2,w/2,d,10).rotateX(Math.PI/2)
      } else if (type === 'cap') {
        primitive = new THREE.CylinderGeometry(2,2,h,9).scale(1,1,1.8)
      } else if (type === 'axial') {
        primitive = new THREE.CylinderGeometry(w/2,w/2,h,7)
      } else {
        primitive = new THREE.BoxGeometry(w,h,d)
      }
      geometry = mergeGeometries(Array.from({length:n},(_,i) =>
        primitive.clone().translate(i*pitch,i*dy,0)))
      rows.set(key,geometry)
    }
    return mesh(part,geometry,mat,x,y,z)
  }
  function cans(part,x,y,n,pitch,paint=red) {
    row(part,nickel,'can',x,y,3.6,4.1,4.1,6,n,pitch)
    row(part,paint,'can',x,y,6.75,3.3,3.3,.4,n,pitch)
  }
  function resistors(part,x,y,n,pitch,paint=brown) {
    row(part,nickel,'bar',x,y,1.2,.42,9,.5,n,pitch)
    row(part,paint,'axial',x,y,2,1.65,5,0,n,pitch)
    row(part,black,'bar',x,y-1.25,2.7,1.55,.75,.4,n,pitch)
  }
  function bank(part,x,y,n) {
    row(part,amber,'cap',x,y,4.2,4,10,7,n,6)
    row(part,nickel,'bar',x,y-6,1.7,.8,5,1.1,n,6)
  }
  function wire(parent,mat,r,points) {
    const spline = new THREE.CatmullRomCurve3(points.map(p => new THREE.Vector3(...p)))
    mesh(parent,new THREE.TubeGeometry(spline,points.length*5,r,6),mat)
  }
  function card(id,title,description,face,x,y,z) {
    const part = group(frame,id+' '+title,x,y,z)
    part.userData.card = {id,title,description,face}
    if (face.endsWith('Y')) part.rotation.x = face === '+Y' ? -Math.PI/2 : Math.PI/2
    else part.rotation.y = face === '-X' ? -Math.PI/2 : Math.PI/2
    return part
  }

  // The card guides sit above the two beds of glass diodes and resistors.
  const gate = card('B6','Diode logic motherboard',
    'Rows of diodes combine signals from the plug-in cards into logic gates. They drive the registers and help choose the next control step.',
    '+Y',0,41.5,-76)
  box(gate,brown,356,1.4,266,0,0,0).rotation.x = Math.PI/2
  for (const [start,count] of [[-98,8],[84,6]]) {
    for (let i=0; i<count; i++) {
      const x = start+i*14
      row(gate,nickel,'bar',x,-121,1.3,12,.58,.58,98,0,2.5)
      row(gate,i%3 === 1 ? brown : copper,'bar',x,-121,2,4.5,1.6,1.6,98,0,2.5)
      row(gate,i%3 === 1 ? gold : black,'bar',x-1,-121,2.8,.8,1.6,.3,98,0,2.5)
      for (const dx of [-6,6]) row(gate,nickel,'bar',x+dx,-121,1.5,1,1.1,1.7,98,0,2.5)
    }
  }
  for (const x of [-146,-126,22,38,56]) {
    for (const z of [-144,-7]) {
      box(gate,teal,9,71,6,x,-76-z,3.4)
      box(gate,black,2.2,68,.7,x,-76-z,6.4)
      for (const dx of [-2.5,2.5]) row(gate,gold,'bar',x+dx,-108-z,6.6,1.4,1.4,1,20,0,3.35)
    }
  }
  for (const [x,w] of [[-136,56],[39,62]]) {
    for (const z of [-210,51]) {
      box(frame,alloy,w,44,2,x,65,z,.8)
      box(frame,alloy,w,2,8,x,86,z,.6)
      for (const dx of [-w/2+5,w/2-5]) cylinder(frame,nickel,2.3,1.2,x+dx,87.5,z,8)
    }
    cylinder(frame,alloy,2.25,260,x-w/2+1,73,-80).rotation.x = Math.PI/2
    box(frame,alloy,w,1.5,257,x,43,-80)
    for (const z of [-94,-83,-72,-61]) cylinder(frame,black,3.25,.3,x,43.8,z,12)
  }

  // HP used two combs of contacts and colour-coded pullers on the long boards.
  function plugin(id,x,title,description,puller,number,top) {
    const part = card(id,title,description,'-X',x,44,-207)
    const bottom = [[0,5],[30,5],[30,0],[96,0],[96,5],[167,5],[167,0],[233,0],[233,5],[252,5]]
    const outline = [...bottom,[252,36],[244,46],[218,46],[189,56],...top,[0,56]]
    pcb(part,252,75,outline,number,[[30,0,20],[167,0,20]])
    for (const end of [0,252]) {
      const sign = end ? 1 : -1
      const y = end ? 36 : 41
      box(part,puller,11,5,4,end+sign*2,y,0,1).rotation.z = sign*.26
      cylinder(part,nickel,1.45,5,end-sign*2,y,0,10).rotation.x = Math.PI/2
    }
    return part
  }

  // B1 has a U-shaped bundle of enamelled wires passing through ferrites.
  const logic = plugin('B1',-146,'Clock and control ROM',
    'A crystal sets the timing. A selected wire threads some of the 29 ferrite rings to produce the control signals for one step.',
    blue,'09100-66551',[[181,70],[171,70],[171,75],[114,75],[114,70],[76,70]])
  row(logic,gold,'bar',115,72.4,.95,2.5,5.2,.5,16,3.57)
  for (const [x,y,n] of [[15,16,9],[68,16,7],[120,16,5],[165,16,10],
                          [36,56,6],[113,57,4],[182,45,4]]) {
    cans(logic,x,y,n,5.4)
  }
  for (const [x,y,n] of [[7,38,5],[37,44,15],[38,33,12],[84,42,20],
                          [145,39,11],[46,61,8],[207,26,4],[207,37,4],[228,32,5]]) {
    resistors(logic,x,y,n,3.2)
  }
  for (const x of [85,97,109,121]) {
    box(logic,blue,2,16,11,x,56,6)
    row(logic,gold,'bar',x,51,11.4,2.2,1,1.4,3,0,5)
  }
  box(logic,nickel,9,13,10,156,56,5.5,3)
  cylinder(logic,amber,5.2,2,173,55,6,12).rotation.z = Math.PI/2
  row(logic,black,'ring',35,24,5,0,0,0,23,7.8)
  row(logic,nickel,'bar',35,24,1.3,.7,10,1,23,7.8)
  for (const x of [26,222]) {
    row(logic,black,'ring',x,30,5,0,0,0,3,6).rotation.z = Math.PI/2
  }
  for (let i=0; i<5; i++) {
    const y = 24+(i-2)*.58
    const z = i%2 ? 5.5 : 4.7
    wire(logic,i%2 ? copper : red,.4,[[24+i,51,1],[26,44,z],[26,28,z],[35,y,z],
      [117,y,z],[210,y,z],[222,28,z],[222,43,z],[220+i,45,1]])
  }

  // Two identical 20-bit J-K flip-flop cards, each with 40 red upright parts.
  const flip = plugin('B2',-126,'Left flip-flop card',
    'Twenty J-K flip-flops hold processor state. Nine of them select one of the 512 words in the program ROM.',
    red,'09100-66502',[[182,68],[177,68],[177,74],[106,74],[106,69],[80,69]])
  row(flip,gold,'bar',107,71,.95,2.35,6,.5,20,3.56)
  for (const [x,y,n] of [[8,22,39],[11,27,39]]) cans(flip,x,y,n,6)
  resistors(flip,8,14,78,3)
  row(flip,red,'bar',9,37,6,1.8,13,11,40,5.8)
  row(flip,copper,'bar',10,37,5,.92,12,7,40,5.8)
  cylinder(flip,amber,4.2,2,193,49,1.6,12).rotation.x = Math.PI/2
  const other = flip.clone()
  frame.add(other)
  other.position.x = 56
  other.name = 'B5 Right flip-flop card'
  other.userData.card = {id:'B5',title:'Right flip-flop card',face:'-X',
    description:'The second bank of twenty J-K flip-flops stores processor state. It uses the same replaceable card as the left bank.'}

  // The B model separates the address drivers from the core plane.
  const top = [[181,66],[177,66],[177,70],[103,70],[103,66],[81,66]]
  const driver = plugin('B3',22,'Core address drivers',
    'The two orange rows contain 52 capacitors. The drivers select one of 20 rows and one of 32 columns in magnetic memory.',
    ivory,'09100-66553',top)
  bank(driver,6,52,31)
  bank(driver,90,15,21)
  for (const y of [25,33,41]) cans(driver,7,y,33,7.1)
  resistors(driver,9,15,23,3.3)
  resistors(driver,200,44,6,3.2)
  for (const x of [188,208]) wire(driver,copper,.72,[[x,45,1],[x,52,7],[x+6,50,8],[x+7,45,1]])
  const sense = plugin('B4',38,'Core sense and inhibit',
    'Six channels detect bits as the cores switch. Each inhibit driver controls which value is written back after a read.',
    ivory,'09100-66554',top)
  for (const y of [17,33,49]) {
    for (const x of [34,165]) {
      cans(sense,x,y,7,6.1)
      resistors(sense,x,y-6,10,4)
      cylinder(sense,nickel,4.3,7,x+45,y-(y===49 ? 5 : 0),4,10).rotation.x = Math.PI/2
    }
  }
  resistors(sense,6,36,7,3.5)
  cans(sense,7,24,4,6)
  for (const x of [104,156]) row(sense,nickel,'bar',x,9,2,1.4,1.4,2.8,20,0,2.6)

  const core = card('Core','Magnetic core plane',
    'Each ferrite ring stores one bit, even with power off. Six planes of 20 × 32 rings hold 3,840 bits for data, programs and working storage.',
    '-X',30.8,50,-77)
  box(core,teal,57,57,1.4,0,28,0)
  for (const dx of [-26,26]) row(core,gold,'bar',dx,3,0,1,1,11,20,0,2.6)
  for (const y of [2,54]) row(core,gold,'bar',-23,y,0,1,1,11,19,2.55)
  const cover = material(0xf6edca,.46)
  cover.transparent = true
  cover.opacity = .21
  box(core,cover,49,49,2,0,28,2,1)
  for (const x of [-12,12]) {
    for (const y of [12,28,44]) {
      box(core,black,22,14,.5,x,y,.85)
      row(core,copper,'bar',x-10,y,1.2,.5,13,.3,20,1.05)
      row(core,gold,'bar',x,y-6.5,1.3,21,.16,.2,32,0,.42)
    }
  }
  const bridge = card('Bridge','Memory interconnect',
    'This short board joins two 36-contact sockets. It carries select signals between the matched memory boards.',
    '+Y',30,121,-67)
  box(bridge,teal,31,81,1.5,0,0,0)
  for (const x of [-8,8]) {
    box(bridge,blue,11,78,7,x,0,-4.2)
    for (const dx of [-2.5,2.5]) row(bridge,nickel,'bar',x+dx,-34,1.1,1.5,1.5,1,18,0,4)
  }

  // Each sideboard carries two rows of edge sockets linking the gating
  // board above to the ROM assembly below. Their component sides face in.
  for (const left of [true,false]) {
    const part = left
      ? card('B9','Branch and error logic',
        'This sideboard helps select the next microcode branch. A separate flip-flop keeps the computation error lamp lit until reset.',
        '+X',-178,34,53)
      : card('B8','Instruction decoder',
        'The right sideboard decodes signals from the even-numbered program ROM outputs and also receives the mains timing signal.',
        '-X',178,34,-209)
    const tab = left ? 214 : 13
    const outline = [[0,0],[262,0],[262,40],[tab+35,40],[tab+35,46],[tab,46],[tab,40],[0,40]]
    pcb(part,262,46,outline,left ? '09100-66509' : '09100-66508')
    for (const y of [4,12]) {
      for (const x of [43,128,213]) {
        if (!left && y === 4 && x === 43) continue
        box(part,black,82,6,7,x,y,4)
        row(part,gold,'bar',x-38,y,8,2.3,3,2,20,4)
      }
    }
    resistors(part,11,22,left ? 39 : 63,3.7)
    if (left) {
      cans(part,12,28,14,12)
      resistors(part,11,35,36,4)
    } else {
      for (const x of [13,82,151]) cans(part,x,29,10,6.5,nickel)
      cans(part,14,36,8,19)
    }
    row(part,gold,'bar',tab+2,43,.9,2.5,6,.4,10,3.3)
  }

  // Assembly 7 lies face down between the motherboard and the base.
  const rom = card('B11','Printed-circuit program ROM',
    'The pattern of conductors inside this multilayer board permanently encodes 512 words of 64 bits. Pulses in the tracks induce a signal in the sense lines.',
    '-Y',0,39,-42)
  // The plated reverse side faces up and is more distinctive in inspection.
  rom.userData.card.face = '+Y'
  const foil = material(0xffffff,.5,.26)
  foil.map = texture(835,965,drawROM)
  box(rom,foil,167,193,1.6,0,0,0)
  for (const side of [-1,1]) {
    row(rom,gold,'bar',side*74,-48,1,4,1.2,.6,35,0,2.8)
    for (const y of [-89,89]) cylinder(rom,nickel,2.6,1,side*78,y,1,8).rotation.x = Math.PI/2
  }
  for (const [y,count] of [[-66,15],[69,10]]) {
    for (let i=0; i<count; i++) {
      row(rom,y < 0 ? nickel : copper,'bar',-65,y+i*2.85-17,1,1.4,1.4,.8,47,2.8)
    }
  }
  // The gold face is recessed between the two contact fields.
  box(rom,gold,139,96,.6,0,-4,-1.1)
  box(rom,black,137,33,.5,0,67,-1.1)
  for (let i=0; i<10; i++) {
    row(rom,copper,'bar',-65,53+i*3,-1.5,2.1,2,.5,46,2.9)
  }
  for (const y of [49,86]) box(rom,alloy,143,3,.8,0,y,-1.35)
  for (const x of [-70,70]) box(rom,alloy,3,38,.8,x,67,-1.35)
  for (const x of [-75,75]) {
    row(rom,nickel,'bar',x,-35,-1,7,1.3,.7,32,0,2.5)
    for (const y of [-89,89]) cylinder(rom,nickel,2.6,1,x,y,-1.1,8).rotation.x = Math.PI/2
  }
  for (let y=-83; y<-55; y+=6) {
    row(rom,nickel,'can',-59,y,-1.2,4,4,.8,20,6.2)
    row(rom,gold,'bar',-58,y,-1,5,1,.6,20,6.2)
  }
  const decoder = card('B12','Program ROM drivers',
    'The decoder selects a drive line for the requested ROM address. Its pulse lets the two amplifier cards read that word.',
    '-Y',-175,39,-207)
  decoder.scale.z = .8
  pcb(decoder,350,66,[[0,0],[350,0],[350,66],[0,66]],'09100-66572')
  for (const x of [45,108,171,234]) {
    resistors(decoder,x,15,15,3.5)
    cans(decoder,x,25,8,6,nickel)
    resistors(decoder,x,38,16,3.5)
    cans(decoder,x,51,9,6)
  }
  row(decoder,gold,'bar',3,4,1,6,2,.5,19,0,3.2)
  for (const side of [-1,1]) {
    const odd = side < 0
    const senseROM = card(odd ? 'B13' : 'B14',odd ? 'Odd ROM sense amplifiers' : 'Even ROM sense amplifiers',
      odd ? 'These circuits amplify the 32 odd-numbered bits of each ROM word. Some of these bits select the next address or control a branch.'
          : 'These circuits amplify the 32 even-numbered bits of each ROM word. Their outputs feed the instruction decoder on the right sideboard.',
      '-Y',side*129,39,-42)
    box(senseROM,teal,89,191,1.5,0,0,0)
    for (const x of [3,26]) {
      row(senseROM,nickel,'can',side*x,-87,3,4.2,4.2,4,32,0,5.6)
      row(senseROM,brown,'bar',side*(x+8),-87,2,9,2,2,32,0,5.6)
      row(senseROM,nickel,'bar',side*(x+8),-87,1.2,13,.6,.6,32,0,5.6)
    }
    row(senseROM,amber,'bar',-side*31,-87,3,8,4,4,32,0,5.6)
    row(senseROM,gold,'bar',side*41,-82,1.1,6,2,.4,40,0,4.1)
  }

  // Wiring harness from the rear of the sideboard to the lid connection.
  box(frame,ivory,22,47,12,-172,58,-214,1)
  for (const [i,mat] of [ivory,red,blue,black,gold,ivory].entries()) {
    const x = -176+i*1.65
    wire(frame,mat,.9,[[x,80,-214],[x,92,-213],[x,96,-199],[x,91,-177],
      [x,81,-164],[x,69,-157]])
  }
  box(frame,black,11,5,2.6,-172,91,-177,.9)
}

// The masked faces use a single drawn texture per shape, including the
// fan-out from each edge connector and the small punched solder pads.
function pcb(part,w,h,edge,number,contacts=[]) {
  const outline = new THREE.Shape(edge.map(([x,y]) => new THREE.Vector2(x,y)))
  const shape = new THREE.ExtrudeGeometry(outline,{depth:1.5,bevelEnabled:false})
  shape.translate(0,0,-.75)
  const {position,uv} = shape.attributes
  for (let i=0; i<uv.count; i++) uv.setXY(i,position.getX(i)/w,position.getY(i)/h)
  const laminate = material(0xffffff,.5,.16)
  laminate.map = texture(w*4,h*4,ctx => {
    ctx.scale(4,4)
    ctx.fillStyle = '#24575b'
    ctx.fillRect(0,0,w,h)
    ctx.fillStyle = '#e2bd72'
    ctx.font = 'bold 2.25px sans-serif'
    ctx.fillText(number,w/2-14,h-6)
    ctx.fillText('MADE IN U.S.A.',w/2-14,h-8.7)
    ctx.translate(0,h)
    ctx.scale(1,-1)
    ctx.lineWidth = .61
    ctx.strokeStyle = '#d6b56d'
    function trace(...points) {
      ctx.beginPath()
      for (const [x,y] of points) ctx.lineTo(x,y)
      ctx.stroke()
    }
    for (const [start,y,count] of contacts) {
      for (let i=0; i<count; i++) {
        const x = start+1.7+i*3.3
        ctx.fillRect(x-1.35,y,2.7,5)
        const end = x+(i-10)*.9
        trace([x,5],[end,13],[end,20])
      }
    }
    const flip = number === '09100-66502'
    if (flip) {
      ctx.lineWidth = 1.2
      for (let i=0; i<20; i++) {
        const x = 107+i*3.56
        const end = 9+i*11.6
        if (i < 8) {
          trace([x,69],[x,67-1.8*i],[76+i*3,67-1.8*i],[end,54-i],[end,42])
        } else {
          trace([x,69],[x,i<12 ? 52 : 60],[end,44],[end,40])
        }
      }
      ctx.lineWidth = .65
      for (let i=0; i<40; i++) {
        const x = 9+i*5.8
        trace([x,43],[x-2.2,41],[x-2.2,31],[x,29],[x,25],[x+1.5,22],[x+1.5,17])
      }
    }
    ctx.lineWidth = .42
    ctx.strokeStyle = '#c3a46b'
    for (let y=13; y<h-5; y+=5) {
      if (flip && y>29) break
      for (let x=5; x<w-6; x+=6) {
        if (contacts.length && y<20) continue
        const style = (x*13+y*19+x*y)%11
        if (style<3) trace([x,y],[x+6,y])
        if (style===3) trace([x,y],[x,y+3],[x+2,y+5],[x+6,y+5])
        if (style===4) trace([x,y],[x+3,y],[x+6,y+3],[x+6,y+5])
        if (style>6) trace([x,y],[x,y+5])
        ctx.fillStyle = '#ddbb7e'
        ctx.beginPath()
        ctx.arc(x,y,.74,0,2*Math.PI)
        ctx.fill()
        ctx.fillStyle = '#f7edcd'
        ctx.fillRect(x-.45,y-.35,.8,.7)
      }
    }
  })
  mesh(part,shape,laminate)
}

function drawROM(ctx,w,h) {
  ctx.fillStyle = '#4c8062'
  ctx.fillRect(0,0,w,h)
  ctx.fillStyle = '#343934'
  ctx.fillRect(66,670,703,248)
  ctx.strokeStyle = '#7c9b68'
  for (let x=76; x<w-75; x+=4) {
    ctx.beginPath()
    ctx.moveTo(x,260)
    ctx.lineTo(x,640)
    ctx.stroke()
  }
  ctx.font = 'bold 13px monospace'
  ctx.fillStyle = '#1f3928'
  ctx.fillText('09100-66576',70,34)
  for (let i=0; i<16; i++) {
    ctx.fillText(String(i).padStart(2,'0'),76+i*42,217)
  }
}
