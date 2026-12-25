import * as THREE from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { box, cylinder, group, material, mesh, texture } from './parts.js'
import { drawLaminate } from './pcb.js'

// Board numbers follow the 9100B factory interconnect drawing, sheet 1.
// HP services B2 and B5 as the same part and B3 and B4 as a matched pair.
// Layout references: pa4tim.nl/?p=3964, analogmiko.com/content/HP9100B_Repair/
// and homepage.cs.uiowa.edu/~jones/core/hp9100b/. Traces are illustrative.
export function addChassis(root) {
  const frame = group(root,'Logic chassis')
  const alloy = material(0xc1bfb0,.38,.53)
  const nickel = material(0xe2dfd2,.22,.62)
  const gold = material(0xe7bc67,.27,.56)
  const black = material(0x26252b,.62)
  const ivory = material(0xdcd6b8,.56)
  const teal = material(0x167d76,.43)
  const blue = material(0x244e91,.43)
  const amber = material(0xc95016,.27)
  const red = material(0xa43421,.3)
  const copper = material(0x823923,.32,.4)
  const brown = material(0x6c4326,.5)
  const oxide = material(0x3e664c,.39)

  // Local XY is the component side. Small parts in a row share one mesh.
  // The cache is scoped to the open lid so it can all be released on close.
  const rows = new Map()
  const artwork = new Map()
  function pcb(part,w,h,number,edge,x=0,y=0) {
    const outline = edge ?? [[0,0],[w,0],[w,h],[0,h]]
    const substrate = material(0xffffff,.49,.28)
    mesh(part,makeBoard(w,h,outline),substrate,x,y,0)
    artwork.set(part,{w,h,number,x,y,substrate,pins:[]})
  }
  // Drill locations and plated pads follow the 3D components on both faces.
  function pins(part,x,y,n,dx,dy=0) {
    const map = artwork.get(part)
    map.pins.push([x-map.x,y-map.y,n,dx,dy])
  }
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
    pins(part,x-1.45,y-1.25,n,pitch)
    pins(part,x+1.45,y-1.25,n,pitch)
    pins(part,x,y+1.5,n,pitch)
  }
  function resistors(part,x,y,n,pitch,paint=brown) {
    row(part,nickel,'bar',x,y,1.2,.42,9,.5,n,pitch)
    row(part,paint,'axial',x,y,2,1.65,5,0,n,pitch)
    row(part,black,'bar',x,y-1.25,2.7,1.55,.75,.4,n,pitch)
    row(part,gold,'bar',x,y+1.35,2.7,1.55,.57,.4,n,pitch)
    for (const dy of [-4.5,4.5]) pins(part,x,y+dy,n,pitch)
  }
  function bank(part,x,y,n) {
    row(part,amber,'cap',x,y,4.2,4,10,7,n,6)
    row(part,nickel,'bar',x,y-6,1.7,.8,5,1.1,n,6)
    for (const dx of [-1.2,1.2]) pins(part,x+dx,y-6,n,6)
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
  pcb(gate,356,266,'09100-66556',null,-178,-133)
  for (const [start,count] of [[-98,8],[84,6]]) {
    for (let i=0; i<count; i++) {
      const x = start+i*14
      row(gate,nickel,'bar',x,-121,1.3,12,.58,.58,98,0,2.5)
      row(gate,i%3 === 1 ? brown : copper,'bar',x,-121,2,4.5,1.6,1.6,98,0,2.5)
      row(gate,i%3 === 1 ? gold : black,'bar',x-1,-121,2.8,.8,1.6,.3,98,0,2.5)
      for (const dx of [-6,6]) {
        row(gate,nickel,'bar',x+dx,-121,1.5,1,1.1,1.7,98,0,2.5)
        pins(gate,x+dx,-121,98,0,2.5)
      }
    }
  }
  for (const x of [-146,-126,22,38,56]) {
    for (const z of [-144,-7]) {
      box(gate,teal,9,71,6,x,-76-z,3.4)
      box(gate,black,2.2,68,.7,x,-76-z,6.4)
      for (const dx of [-2.5,2.5]) {
        row(gate,gold,'bar',x+dx,-108-z,6.6,1.4,1.4,1,20,0,3.35)
        pins(gate,x+dx,-108-z,20,0,3.35)
      }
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
    pcb(part,252,75,number,outline)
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
  for (const y of [19,29]) pins(logic,35,y,23,7.8)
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
  for (const y of [30,44]) pins(flip,9,y,40,5.8)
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
  for (const x of [104,156]) {
    row(sense,nickel,'bar',x,9,2,1.4,1.4,2.8,20,0,2.6)
    pins(sense,x,9,20,0,2.6)
  }

  const core = card('Core','Magnetic core plane',
    'Each ferrite ring stores one bit, even with power off. Six planes of 20 × 32 rings hold 3,840 bits for data, programs and working storage.',
    '-X',30.8,50,-77)
  pcb(core,57,57,'09100-66567',null,-28.5,-.5)
  for (const dx of [-26,26]) {
    row(core,gold,'bar',dx,3,0,1,1,11,20,0,2.6)
    pins(core,dx,3,20,0,2.6)
  }
  for (const y of [2,54]) {
    row(core,gold,'bar',-23,y,0,1,1,11,19,2.55)
    pins(core,-23,y,19,2.55)
  }
  const cover = material(0xf6edca,.46)
  cover.transparent = true
  cover.opacity = .16
  box(core,cover,49,49,2,0,28,2,1)
  const ferrite = material(0xffffff,.36,.31)
  ferrite.map = texture(440,280,drawCores)
  for (const x of [-12,12]) {
    for (const y of [12,28,44]) {
      box(core,ferrite,22,14,.5,x,y,.85)
    }
  }
  const bridge = card('Bridge','Memory interconnect',
    'This short board joins two 36-contact sockets. It carries select signals between the matched memory boards.',
    '+Y',30,121,-67)
  pcb(bridge,31,81,'0911-66568',null,-15.5,-40.5)
  for (const x of [-8,8]) {
    box(bridge,blue,11,78,7,x,0,-4.2)
    for (const dx of [-2.5,2.5]) {
      row(bridge,nickel,'can',x+dx,-34,1.1,1.5,1.5,1,18,0,4)
      pins(bridge,x+dx,-34,18,0,4)
    }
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
    pcb(part,262,46,left ? '09100-66509' : '09100-66508',outline)
    for (const y of [4,12]) {
      for (const x of [43,128,213]) {
        if (!left && y === 4 && x === 43) continue
        box(part,black,82,6,7,x,y,4)
        row(part,gold,'bar',x-38,y,8,2.3,3,2,20,4)
        pins(part,x-38,y,20,4)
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
  pcb(rom,167,193,'09100-66576',null,-83.5,-96.5)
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
  const plating = material(0xf2c577,.34,.61)
  plating.map = texture(540,360,drawPlating)
  box(rom,plating,139,96,.6,0,-4,-1.1)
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
  pcb(decoder,350,66,'09100-66572')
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
    pcb(senseROM,89,191,odd ? '09100-66513' : '09100-66514',null,-44.5,-95.5)
    for (const x of [3,26]) {
      row(senseROM,nickel,'can',side*x,-87,3,4.2,4.2,4,32,0,5.6)
      row(senseROM,x===3 ? oxide : black,'can',side*x,-87,5,3.2,3.2,.3,32,0,5.6)
      row(senseROM,brown,'bar',side*(x+8),-87,2,9,2,2,32,0,5.6)
      row(senseROM,nickel,'bar',side*(x+8),-87,1.2,13,.6,.6,32,0,5.6)
      for (const dx of [-2,2,14.5]) pins(senseROM,side*(x+dx),-87,32,0,5.6)
    }
    row(senseROM,nickel,'can',-side*11,-87,3,3.6,3.6,4,32,0,5.6)
    row(senseROM,black,'bar',-side*20,-87,2,7,2,2,32,0,5.6)
    row(senseROM,gold,'bar',-side*20,-87,2,1.2,2.2,2.3,32,0,5.6)
    for (const x of [-23,-17,-11,35]) pins(senseROM,side*x,-87,32,0,5.6)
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

  for (const [part,layout] of artwork) finishBoard(layout,part.userData.card.id)
}

// Stack the two distinct faces in one atlas so the copper, plated holes
// and markings stay registered even in the exported GLB.
function makeBoard(w,h,edge) {
  const outline = new THREE.Shape(edge.map(([x,y]) => new THREE.Vector2(x,y)))
  const shape = new THREE.ExtrudeGeometry(outline,{depth:1.5,bevelEnabled:false})
  shape.translate(0,0,-.75)
  const {position,normal,uv} = shape.attributes
  for (let i=0; i<uv.count; i++) {
    const z = normal.getZ(i)
    if (Math.abs(z)<.5) uv.setXY(i,.6/w,.6/h)
    else uv.setXY(i,position.getX(i)/w,(position.getY(i)/h+(z<0 ? 1 : 0))/2)
  }
  return shape
}

function finishBoard(layout,id) {
  const {w,h,substrate} = layout
  const scale = w<80 ? 6 : w*h>25000 ? 3 : w===252 ? 5 : 4
  const image = document.createElement('canvas')
  image.width = w*scale
  image.height = 2*h*scale
  const ctx = image.getContext('2d',{willReadFrequently:true})
  for (const back of [true,false]) {
    ctx.save()
    ctx.setTransform(scale,0,0,-scale,0,h*scale*(back ? 1 : 2))
    ctx.beginPath()
    ctx.rect(0,0,w,h)
    ctx.clip()
    drawLaminate(ctx,w,h,back)
    drawFoil(ctx,layout,id,back)
    ctx.restore()
  }
  substrate.map = new THREE.CanvasTexture(image)
  substrate.map.colorSpace = THREE.SRGBColorSpace
  substrate.map.anisotropy = 8

  // Pack metalness and roughness together, sampling the brighter plated
  // surfaces separately from the matte resin. No GPU readback is needed.
  const mask = document.createElement('canvas')
  mask.width = 2*w
  mask.height = 4*h
  const brush = mask.getContext('2d',{willReadFrequently:true})
  brush.drawImage(image,0,0,mask.width,mask.height)
  const pixels = brush.getImageData(0,0,mask.width,mask.height)
  for (let i=0; i<pixels.data.length; i+=4) {
    const plated = pixels.data[i]>140
    pixels.data[i] = 255
    pixels.data[i+1] = plated ? 90 : 204
    pixels.data[i+2] = plated ? 155 : 16
  }
  brush.putImageData(pixels,0,0)
  substrate.metalness = .75
  substrate.roughness = .66
  substrate.metalnessMap = substrate.roughnessMap = new THREE.CanvasTexture(mask)
}

// A small domed solder joint, reused for every termination on the reverse.
function solderPad(back) {
  const pad = document.createElement('canvas')
  pad.width = pad.height = 24
  const ctx = pad.getContext('2d',{willReadFrequently:true})
  const gradient = ctx.createRadialGradient(8,15,1.4,12,12,11)
  const colors = back ? ['#fffdeb','#ebe3ce','#898681','#453e38','#dbc17f']
                      : ['#f7edbf','#867561','#d0a456','#ffe8a5','#866234']
  colors.forEach((value,i) => gradient.addColorStop(i/4,value))
  ctx.fillStyle = gradient
  ctx.beginPath()
  ctx.arc(12,12,11,0,Math.PI*2)
  ctx.fill()
  ctx.fillStyle = back ? '#fff' : '#423d32'
  ctx.fillRect(10,10,4,4)
  return pad
}

function drawFoil(ctx,{w,h,number,pins},id,back) {
  const flip = id==='B2'
  const gate = id==='B6'
  const gold = ctx.createLinearGradient(0,0,w,h)
  gold.addColorStop(0,'#bd9147')
  gold.addColorStop(.24,'#efd18a')
  gold.addColorStop(.72,'#d6ad5a')
  gold.addColorStop(1,'#fce4a4')
  const ink = back ? '#b4b87a' : gold
  ctx.fillStyle = gate ? '#7439159c' : back ? '#273d523d' : '#271e344d'
  ctx.fillRect(0,0,w,h)
  ctx.strokeStyle = ink
  ctx.lineCap = 'round'
  ctx.lineJoin = 'round'
  ctx.lineWidth = back ? .4 : .6
  function line(...points) {
    ctx.beginPath()
    for (const [x,y] of points) ctx.lineTo(x,y)
    ctx.stroke()
  }
  function contact(x,y,width,height) {
    ctx.fillStyle = gold
    ctx.fillRect(x-width/2,y,width,height)
    ctx.fillStyle = '#fff5c888'
    ctx.fillRect(x-width/2,y,.24,height)
    ctx.fillStyle = '#543f2d'
    ctx.fillRect(x-.38,y+height-.9,.76,.76)
  }

  // Gold combs, perimeter traces and the upper fans differ on each board.
  if (w===252) {
    for (const start of [30,167]) {
      for (let i=0; i<20; i++) {
        const x = start+1.7+i*3.3
        const end = x+(i-10)*(back ? 1 : 1.43)
        const rise = 6.2+Math.abs(i-10)*.42
        contact(x,0,2.7,5.1)
        line([x,5],[x,6],[end,rise+2],[end,back ? 14 : 18])
      }
    }
    for (let i=0; i<3; i++) {
      const inset = 2+i*1.25
      line([30+i*3.3,5],[29+i*3.3,5+inset],[inset,5+inset],[inset,42+i*2])
      line([232-i*3.3,5],[233-i*3.3,5+inset],[247-inset,5+inset],[247-inset,24+i*2])
    }
    const count = flip ? 20 : id==='B1' ? 16 : 18
    const start = flip ? 107 : id==='B1' ? 115 : 105.5
    const pitch = count===18 ? 3.97 : 3.56
    const y = flip ? 68 : id==='B1' ? 69 : 64
    for (let i=0; i<count; i++) {
      const x = start+i*pitch
      contact(x,y,2.5,6)
      if (flip && !back) {
        const end = 9+i*11.6
        ctx.lineWidth = .86
        if (i<8) line([x,69],[x,67-1.8*i],[76+i*3,67-1.8*i],[end,54-i],[end,44])
        else line([x,69],[x,i<12 ? 52 : 60],[end,44])
      } else {
        const end = x+(i-count/2)*(back ? 3.8 : 1.5)
        line([x,y],[x,y-2],[end,y-10],[end,back ? 38 : 48])
      }
    }
    if (flip && !back) {
      ctx.lineWidth = .62
      for (let i=0; i<40; i++) {
        const x = 9+i*5.8
        line([x,44],[x-2,41],[x-2,32],[x,30],[x,25],[x+1.5,22],[x+1.5,17])
      }
    }
    if (id==='B1') {
      for (let i=0; i<4; i++) {
        line([6+i*2,40],[6+i*2,52-i],[74+i*3,64-i],[109,64-i],[112+i*3,61-i])
        line([181+i*4,44],[181+i*4,41-i],[153-i*4,41-i],[153-i*4,29+i])
        line([115+i*2,16],[115+i*2,10+i],[152+i*3,10+i],[163+i*3,19])
      }
      for (let i=0; i<8; i++) {
        const x = 41+i*9.6
        line([x,43],[x+2,45],[x+2,57],[x+5,60])
      }
    }
    if (id==='B3') {
      for (let i=0; i<3; i++) {
        const y = 24+i*8
        for (let x=14; x<214; x+=35.5) {
          line([x,y],[x+4,y-2.8],[x+26,y-2.8],[x+28,y])
        }
      }
    }
    if (id==='B4') {
      for (let i=0; i<20; i++) {
        const y = 9+i*2.6
        line([104,y],[97,y],[91,y-1.5],[60+i%4*4,y-1.5])
        if (y<49) line([156,y],[162,y],[165,y+1.5],[182+i%4*3,y+1.5])
        if (back) line([104,y],[113,y],[118,y+1.5],[146,y+1.5],[151,y],[156,y])
      }
    }
  } else if (gate) {
    ctx.lineWidth = .52
    for (const start of [32,52,200,216,234]) {
      for (let i=0; i<20; i++) {
        for (const side of [-1,1]) {
          const y = 133+side*(36+i*3.35)
          const end = start<100 ? 74 : start===234 ? 256 : 184
          line([start,y],[start+6,y],[end-8,y+side*13],[end,y+side*13])
        }
      }
    }
    for (let i=0; i<9; i++) {
      line([9+i*1.5,15],[9+i*1.5,242-i*2],[15+i*1.5,248-i*2],[32,248-i*2])
    }
  } else if (id==='Core') {
    for (let i=0; i<19; i++) {
      const x = 5.5+i*2.55
      line([x,2.5],[x,9],[x+1,10],[x+1,49],[x,50],[x,54.5])
    }
    if (back) {
      for (let i=0; i<20; i++) {
        const y = 3.5+i*2.6
        line([2.5,y],[7,y],[9,y+1],[48,y+1],[50,y],[54.5,y])
      }
    }
  } else if (id==='B8' || id==='B9') {
    for (let i=0; i<10; i++) {
      const x = (id==='B8' ? 15 : 216)+i*3.3
      contact(x,40,2.5,6)
      line([x,40],[x,38-i*.7],[x+(id==='B8' ? 18 : -18),23-i*.6])
    }
    for (let i=0; i<6; i++) {
      const x = id==='B8' ? 61+i*3 : 168+i*3
      line([x,12],[x,16],[x+12,20+i],[x+29,20+i])
    }
  } else if (id==='Bridge') {
    for (let i=0; i<18; i++) {
      const y = 6.5+i*4
      if (back) line([5,y],[7,y-2],[24,y-2],[26,y])
      else line([5,y],[10,y],[12,y+1.3],[19,y+1.3],[21,y],[26,y])
    }
  } else if (id==='B12') {
    for (let i=0; i<19; i++) {
      const y = 4+i*3.2
      contact(3,y-1,6,2)
      line([6,y],[11+i,y],[43+i*1.9,19+i*2.1],[92+i,19+i*2.1])
    }
    for (let i=0; i<5; i++) {
      line([48+i*6,51],[58+i*6,56+i*1.55],[297+i*6,56+i*1.55],
           [313+i*6,40],[313+i*6,15+i*2],[290,15+i*2])
    }
  } else if (id==='B13' || id==='B14') {
    const mirrored = id==='B13'
    for (let i=0; i<32; i++) {
      const y = 8.5+i*5.6
      const points = [[3,y],[16,y],[18,y+2],[29,y+2],[33,y-2],[56,y-2],[58,y],[84,y]]
      line(...points.map(([x,v])=>[mirrored ? w-x : x,v]))
      line(...points.map(([x,v])=>[mirrored ? w-x : x,v+1.4]))
    }
  } else if (id==='B11') {
    for (let i=0; i<32; i++) {
      const y = 61.5+i*2.5
      line([6,y],[14,y],[17,y+1],[151,y+1],[154,y],[161,y])
    }
    if (!back) {
      ctx.fillStyle = '#302e2ecc'
      ctx.fillRect(14,9,139,45)
      for (let i=0; i<16; i++) {
        const x = 15+i*9
        line([x,142],[x+4,147],[x+4,168],[x,173])
      }
    }
  }

  // Alternate traces pass between rows of leads. The reverse runs are
  // independent of the component-side traces, with the same drilled holes.
  const stamp = solderPad(back)
  ctx.lineWidth = back ? .48 : .57
  for (const [x,y,n,dx,dy] of pins) {
    const vertical = Boolean(dy)
    const offset = back ? -1.45 : 1.2
    for (let i=0; i<n; i++) {
      const u = x+dx*i, v = y+dy*i
      const route = (i+Math.round(x*9+y*7)+(back?2:0))%5
      if (vertical) {
        if (gate && i<n-1) line([u,v],[u+offset,v+1],[u+offset,v+dy-1],[u,v+dy])
        if (gate && back && i%4===0) line([u,v],[u-5,v-2.5],[u-10,v-2.5])
      } else if (i<n-1 && route<3) {
        line([u,v],[u+1,v+offset],[u+dx-1,v+offset],[u+dx,v])
      } else if (v>8 && (!flip || v<30 || back)) {
        line([u,v],[u,v-2],[u+offset,v-3.4],[u+offset,v-5.35])
      }
    }
  }
  for (const [x,y,n,dx,dy] of pins) {
    const r = gate ? .97 : back ? 1.04 : .87
    for (let i=0; i<n; i++) {
      ctx.drawImage(stamp,x+dx*i-r,y+dy*i-r,2*r,2*r)
    }
  }

  // The part mark reads in the viewing direction of each face.
  if (id==='Core' && !back) return
  ctx.save()
  ctx.translate(w/2,h/2)
  ctx.scale(back ? -1 : 1,-1)
  if (id==='B11' && back) ctx.rotate(Math.PI)
  ctx.translate(-w/2,-h/2)
  const longROM = id==='B13' || id==='B14'
  const positions = {
    B3:[64,17], B8:[204,14], B9:[173,14], Bridge:[2.2,4.8], B11:[69,h-2],
    B12:[304,h-2], Core:[15,30],
  }
  const [x,y] = positions[id] ?? [w/2-14,longROM ? h-1 : h-6]
  if (id==='Bridge' || longROM || id==='B3') {
    ctx.translate(x,y)
    ctx.scale(.86,.78)
    ctx.translate(-x,-y)
  }
  ctx.fillStyle = '#203f3f77'
  ctx.fillRect(x-2,y-5.2,29,6.1)
  ctx.fillStyle = '#ffe5a0'
  ctx.font = 'bold 2.4px monospace'
  ctx.fillText(number,x+5,y)
  ctx.font = 'bold 1.94px sans-serif'
  ctx.fillText('MADE IN U.S.A.',x+5,y-2.6)
  ctx.strokeStyle = '#e7c67a'
  ctx.lineWidth = .3
  ctx.strokeRect(x-1.5,y-4.5,5,4.5)
  ctx.font = 'bold italic 3.4px serif'
  ctx.fillText('hp',x-1,y-1.3)
  ctx.restore()
}

// Six identical woven patches share the same graphic, including the
// alternating diagonals of the tiny ferrite rings threaded on the wires.
function drawCores(ctx,w,h) {
  ctx.fillStyle = '#392b24'
  ctx.fillRect(0,0,w,h)
  for (let i=0; i<20; i++) {
    const x = (i+.5)*w/20
    ctx.fillStyle = '#bc653c'
    ctx.fillRect(x-1,0,2,h)
    for (let j=0; j<32; j++) {
      const y = (j+.5)*h/32
      if (!i) {
        ctx.fillStyle = '#edba68'
        ctx.fillRect(0,y-.7,w,1.4)
      }
      ctx.beginPath()
      ctx.ellipse(x,y,5.2,2.4,(i+j)%2 ? .61 : -.61,0,Math.PI*2)
      ctx.strokeStyle = '#151515'
      ctx.lineWidth = 2.7
      ctx.stroke()
      ctx.strokeStyle = '#777268'
      ctx.lineWidth = .8
      ctx.stroke()
    }
  }
}

function drawPlating(ctx,w,h) {
  drawLaminate(ctx,w,h)
  const wash = ctx.createLinearGradient(0,h,w,0)
  wash.addColorStop(0,'#dbb975aa')
  wash.addColorStop(.6,'#fffceddd')
  wash.addColorStop(1,'#e7d99fc4')
  ctx.fillStyle = wash
  ctx.fillRect(0,0,w,h)
  ctx.fillStyle = '#7f51262b'
  for (let i=0; i<340; i++) ctx.fillRect((i*311)%w,(i*97)%h,18+i%50,.54)
}
