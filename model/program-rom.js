import * as THREE from 'three'
import { material, texture } from './parts.js'

// PA4TIM, 9100romboard and 9100pcbonder2. The 365 × 535 frame is the
// exposed ROM between the two amplifier strips. Both sides share the same
// centre lines. The conductors within the multilayer stack stay concealed.
const V = THREE.Vector3
const top = 41, step = 9.1
const padX = col => top + col*step
// The exposed run at each end turns back on itself. The separate
// double columns at either side are lands, not through-running zigzags.
// Use the same measured terminal map for the dark foil and each solder cap.
function terminals(land,paired) {
  for(const v of [23,67]) {
    for(const u of [109,130,151,172,193,214,235,256]) {
      for(const t of [v,v+18]) {
        paired([[u,t],[u+6.2,t+2.4],[u+6.2,t+7.8],[u,t+9.4]])
      }
      land(u,v+15)
    }
    for(const u of [46,84,275,312]) {
      for(const y of [v,v+18]) {
        paired([[u+5.5,y],[u,y+2.1],[u,y+7.4],[u+5.5,y+10]])
      }
    }
  }
  for(const x of [64,73,292,301]) {
    for(let i=0;i<9;i++) land(x,24+i*8.76)
  }
  for(const x of [98,125,151,179,209,236,263,286]) land(x,59)
}
const rear = new THREE.Quaternion().setFromAxisAngle(new V(1,0,0),-Math.PI/2)

export function populateROM(b) {
  b.outline=[[5,1],[361,1],[365,534],[0,534]]
  b.tint = '#7daf72b7'
  b.printFace = printFace
  const bronze = material(0x70503a,.46,.58)
  const plate = material(0xa47d47,.42,.71)
  const pad = material(0x4a2c23,.52,.37)
  const lacquer = material(0x472b24,.34,.18)
  const graphite = material(0x352627,.47,.07)
  const rim = material(0xb8af98,.29,.73)
  const dome = new THREE.LatheGeometry([
    [.99,0],[.98,.19],[.85,.42],[.48,.59],[.26,.65],[0,.67]
  ].map(([r,y])=>new THREE.Vector2(r,y)),10)
  const stud = (x,y,z,r) => {
    b.face(pad,b.point(x,y,z),r,.17)
    b.put(dome,b.solder,b.point(x,y,z+.08),new V(r*.68,.65,r*.68),b.axle)
  }

  // Keep a sliver of laminate between adjacent terminal collars. The
  // staggered double rows have a much tighter pitch than the edge studs.
  const lands=[]
  terminals((x,y)=>lands.push([x,y]),points=>lands.push(...points))
  const centres=lands.map(([x,y])=>b.point(x,y))
  for(const [i,[x,y]] of lands.entries()) {
    let radius=1.46
    for(const p of centres) {
      if(p!==centres[i]) radius=Math.min(radius,.46*centres[i].distanceTo(p))
    }
    stud(x,y,.867,radius)
  }
  for(let i=0;i<32;i++) stud(padX(i),109,.88,1.52)

  // Thirty-two vias along each long edge, on oxidised brass contact strips.
  for (const side of [-1,1]) {
    const u=182+side*169
    b.block(bronze,u,251,1.01,10.3,123,.4)
    b.block(plate,u+side*10.75,251,1.22,.4,122.8,.29)
    for(let i=0;i<32;i++){
      const x=u+side*(i%2?4.5:-4.5),y=121+i*8.42
      b.face(pad,b.point(x,y,1.24),1.06,.09)
      b.face(rim,b.point(x,y,1.4),.69,.3)
      b.face(b.dark,b.point(x,y,1.57),.3,.08)
    }
    const x=182+side*166
    for(const y of [35,446,513]) b.hole(x,y)
    for(const y of [8,69,101,393,404]){
      b.face(b.gold,b.point(x,y,.88),1.44,.17)
      b.face(bronze,b.point(x,y,.99),.91,.15)
    }
  }

  // Black insulating terminal panel and its indexed rim. Each contact
  // has a recessed collar and a smaller polished, domed head.
  b.block(graphite,182,470,1,131,57,.38)
  for(let j=0;j<16;j++) for(let i=0;i<32;i++) {
    const x=padX(i),y=413+j*7.8
    b.face(bronze,b.point(x,y,1.25),1.06,.16)
    b.face(b.gold,b.point(x,y,1.41),.76,.18)
    b.put(dome,rim,b.point(x,y,1.5),new V(.56,.48,.56),b.axle)
  }
  for(let i=0;i<8;i++) {
    const u=padX(i*4+1.5)
    b.block(graphite,u,404,1.02,4.3,4.85,.52)
    b.face(lacquer,b.point(u,401,1.24),1.74,.26)
    b.face(rim,b.point(u,401,1.47),.84,.3)
  }

  // Rear. A rectangular gold screen sits between the raised end frame
  // and the two red upright networks at the drive end.
  const screen=material(0xfbd787,.44,.57)
  screen.map=brushedScreen()
  b.block(screen,182,259,-1,154,117,.37)
  b.block(plate,182,68,-.967,133,49,.31)
  // Four turned links and the short sleeves across the centre of the
  // row pairs, visible between the silver end cans on the underside.
  for(const x of [115,159,205,249]) {
    b.wire(rim,.66,b.point(x-16,68,-1.69),b.point(x+16,68,-1.69))
    b.wire(b.silver,1.02,b.point(x-10,68,-1.69),b.point(x+10,68,-1.69))
  }
  for(const x of [12,352]) b.block(bronze,x,259,-1.32,1.2,118,.42)
  for(const y of [129,389]) b.block(rim,182,y,-1.39,155,.74,.82)
  const enamel = material(0x641009,.26,.08)
  for(const x of [62,302]) {
    b.block(enamel,x,72,-3.98,1.93,34,5.93)
    b.block(b.oxide,x,72,-6.92,1.17,33.8,.31)
  }
  for(const x of [37,87,277,327]) for(let i=0;i<4;i++){
    const y=34+i*23.6
    b.put(b.case,b.steel,b.point(x,y,-1.48),new V(1.64,1.23,1.64),rear)
    b.face(rim,b.point(x,y,-6.16),2.61,.16)
  }
  for(let i=0;i<8;i++) for(let j=0;j<4;j++){
    const x=103+22.5*i,y=33+j*23.6
    b.face(bronze,b.point(x,y,-1.23),2.16,.63)
    b.face(b.silver,b.point(x,y,-1.81),1.58,.67)
    b.put(dome,b.steel,b.point(x,y,-2.13),new V(1.4,1.5,1.4),rear)
  }
  for(let i=0;i<32;i++) b.face(b.solder,b.point(padX(i),126,-1.42),1.12,1.02)

  b.block(graphite,182,465,-1.25,133,56,.87)
  for(const x of [17,347]) b.block(rim,x,460,-2.29,10,62,2.8)
  b.block(rim,182,401,-2.42,152,10.8,3)
  for(const x of [17,347]) for(const y of [400,486]) {
    b.face(b.steel,b.point(x,y,-4),2.14,.55)
    b.face(b.dark,b.point(x,y,-4.33),1.47,.23)
    b.block(rim,x,y,-4.51,2.14,.45,.22)
  }
  for(let j=0;j<16;j++) {
    const y=414+j*7.68
    b.block(bronze,182,y,-2.29,130,.54,.54)
    for(let i=0;i<32;i++) {
      const x=padX(i)
      b.face(pad,b.point(x,y,-2.19),.89,1.12)
      b.face(b.gold,b.point(x,y,-2.92),.41,1.2)
    }
  }
}

// A brushed, green-tinted cover with dark alignment and test-point legends.
function printFace(ctx,mask) {
  ctx.save()
  ctx.scale(this.width/365,this.height/535)
  const film=ctx.createLinearGradient(0,0,47,535)
  for(const [t,rgb] of [[0,'#b7e28c78'],[.29,'#9dd28160'],[.66,'#1383614d'],[1,'#13483d8e']]) film.addColorStop(t,rgb)
  ctx.fillStyle=mask?'#11720e':film
  ctx.fillRect(0,0,365,535)
  if(!mask){
    for(let i=0;i<365;i++){
      ctx.fillStyle=i%3?'#13261719':'#fcffd526'
      ctx.fillRect(24,112+i*.76,317,.3+.17*Math.sin(i*2.6))
    }
  }
  // Short isolated links are visible through the green cover. No copper
  // is exposed within the central shielded region.
  ctx.strokeStyle=mask?'#cb7944':'#563b31'
  ctx.lineWidth=3.52
  ctx.lineCap=ctx.lineJoin='round'
  ctx.beginPath()
  terminals(()=>{},points=>{
    ctx.moveTo(...points[0])
    for(const point of points.slice(1)) ctx.lineTo(...point)
  })
  ctx.stroke()
  ctx.fillStyle=mask?'#2c943a':'#3e3528'
  function mark(text,x,y,angle=Math.PI,size=7){
    ctx.save()
    ctx.translate(x,y)
    ctx.rotate(angle)
    ctx.font='bold '+size+'px monospace'
    ctx.textAlign='center'
    ctx.fillText(text,0,0)
    ctx.restore()
  }
  for(let i=0;i<16;i++) {
    mark(String(i*2).padStart(2,'0'),padX(i*2)+1.5,12)
    mark(String(2*i+1),padX(i*2),395,Math.PI,5.4)
  }
  for(let i=0;i<8;i++) {
    mark(String(i).padStart(2,'0'),30,23+i*10.3)
    mark(String(32+i),333,23+i*10.3)
    mark(String(i*2).padStart(2,'0'),34,418+14*i,Math.PI/2,6)
  }
  mark('HP-9100-B',58,5,Math.PI,6)
  mark('09100-66576',353,85,Math.PI/2,5.4)
  ctx.restore()
}

// Uneven tarnish on the brass screen. Coarse oxidation, finer grain
// and longitudinal polishing marks are baked once when the lid opens.
function brushedScreen() {
  return texture(512,384,(ctx,w,h)=>{
    let seed=9100
    const noise=()=>((seed=Math.imul(seed,1664525)+1013904223|0)>>>0)/4294967296
    ctx.fillStyle='#ecc586'
    ctx.fillRect(0,0,w,h)
    for(const size of [12,44,127,512]) {
      const tile=document.createElement('canvas')
      tile.width=size
      tile.height=size*.75
      const brush=tile.getContext('2d')
      const img=brush.createImageData(tile.width,tile.height)
      for(let i=0;i<img.data.length;i+=4) {
        const shade=noise()*255
        img.data.set([shade,shade,shade,255],i)
      }
      brush.putImageData(img,0,0)
      ctx.globalCompositeOperation='overlay'
      ctx.globalAlpha=.26
      ctx.drawImage(tile,0,0,w,h)
    }
    ctx.globalCompositeOperation='source-over'
    ctx.globalAlpha=.18
    for(let i=0;i<420;i++){
      ctx.fillStyle=i%2?'#564423':'#fff8d3'
      ctx.fillRect(noise()*w,noise()*h,noise()*125,.16+noise()*.45)
    }
  })
}
