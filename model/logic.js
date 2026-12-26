// Component and etch layouts measured on PA4TIM's two 800 px photographs
// A1corecontrollogic.jpg (B1) and controlboard1.jpg (the twin B2/B5 cards).
// The positions below use the photographs' top-left origin. The small change
// of scale down the photograph is removed before drawing or placing parts.
import * as THREE from 'three'
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js'
import { group, material, mesh, texture } from './parts.js'
import { drawLaminate } from './pcb.js'

const V = THREE.Vector3
const Y = new V(0,1,0)

export function addLogic(frame) {
  const control = new LogicCard(frame,'B1',-146,'Clock and control ROM',
    'A crystal sets the timing. A selected wire threads some of the 29 ferrite rings to produce the control signals for one step.')
  populateControl(control)
  control.finish()
  const left = new LogicCard(frame,'B2',-126,'Left flip-flop card',
    'Twenty J-K flip-flops hold processor state. Nine of them select one of the 512 words in the program ROM.')
  populateFlipFlops(left)
  left.finish()
  const right = left.part.clone()
  right.name = 'B5 Right flip-flop card'
  right.position.x = 56
  Object.assign(right.userData.card,{id:'B5',title:'Right flip-flop card',
    description:'The second bank of twenty J-K flip-flops stores processor state. It uses the same replaceable card as the left bank.'})
  frame.add(right)
}

export class LogicCard {
  constructor(frame,id,x,title,description) {
    const control = this.control = id === 'B1'
    this.width = 252
    this.top = 22
    this.bottom = control ? 367 : 350
    this.pitch = control ? .343 : .357
    this.height = (this.bottom-this.top)*this.pitch
    const part = this.part = group(frame,id+' '+title,x,44,-207)
    part.rotation.y = -Math.PI/2
    part.scale.y = 74/this.height
    part.userData.card = {id,title,description,face:'-X',expandY:1/part.scale.y}
    this.outline = control ? [
      [31,348],[42,90],[276,44],[370,44],[370,29],[375,23],[530,22],
      [538,25],[541,42],[575,42],[584,22],[689,21],[731,94],[733,176],
      [760,177],[766,350],[713,350],[711,365],[705,367],[520,367],
      [515,364],[514,349],[316,349],[313,365],[309,367],[126,367],[121,363],[120,349]
    ] : [
      [42,331],[54,90],[270,43],[365,42],[367,26],[371,22],[591,22],
      [598,26],[600,40],[632,40],[637,22],[674,22],[737,125],[749,331],
      [697,331],[694,346],[691,350],[510,350],[505,347],[505,332],[315,332],
      [312,347],[309,350],[130,350],[125,346],[125,332]
    ]
    this.planes = []
    this.routes = [[],[]]
    this.pads = []
    this.contact = []
    this.shadows = []
    this.labels = []
    this.backLabels = []
    this.batches = new Map()
    this.cylinder = new THREE.CylinderGeometry(1,1,1,12)
    this.ball = new THREE.SphereGeometry(1,8,4)
    this.spindle = new THREE.CylinderGeometry(1,1,1,6)
    this.cube = new THREE.BoxGeometry()
    this.bead = new THREE.CylinderGeometry(.27,.94,1,6)
    this.case = new THREE.LatheGeometry([
      [0,0],[2.19,0],[2.27,.085],[2.27,.39],[2.15,.49],[1.96,.49],
      [1.96,3.48],[1.88,3.69],[1.73,3.78],[1.6,3.78],[1.56,3.72],[0,3.72]
    ].map(([r,y])=>new THREE.Vector2(r,y)),16)
    this.resistor = new THREE.LatheGeometry([
      [0,-.50],[.74,-.50],[1,-.455],[1,-.34],[.89,-.29],[.89,.29],
      [1,.34],[1,.455],[.74,.50],[0,.50]
    ].map(([r,y])=>new THREE.Vector2(r,y)),10)
    this.silver = material(0xe4e1d8,.22,.67)
    this.solder = material(0xd5d2bf,.28,.57)
    this.gold = material(0xeaca77,.25,.54)
    this.copper = material(0x9b4525,.26,.47)
    this.ceramic = material(0x272221,.33,.08)
    this.ferrite = material(0x2d2525,.39,.22)
    this.blue = material(0x193f75,.36)
    this.oxide = material(0x9f2315,.27)
    this.paint = [0xac1e1a,0x94100f,0xbc3324,0xa6231f].map(c=>material(c,.195,.23))
    this.red = material(0x9d1a0b,.28,.12)
    this.orange = material(0xc74e20,.33)
    this.tan = material(0xa16a45,.45)
    this.dark = material(0x151314,.51)
    this.cream = material(0xe3d2a9,.42)
    this.steel = material(0xbdc2bc,.25,.75)
    this.axle = new THREE.Quaternion().setFromAxisAngle(new V(1,0,0),Math.PI/2)
  }

  point(x,y,z=0) {
    const t = (this.bottom-y)/(this.bottom-this.top)
    const a = this.control ? 31+14*t : 41+17*t
    const width = this.control ? 735-29*t : 709-35*t
    return new V((x-a)*252/width,t*this.height,z)
  }

  put(geo,mat,p,scale=unit,q=identity) {
    if (!this.batches.has(geo)) this.batches.set(geo,new Map())
    const batch = this.batches.get(geo)
    if (!batch.has(mat)) batch.set(mat,[])
    batch.get(mat).push(new THREE.Matrix4().compose(p,q,scale))
  }
  wire(mat,r,a,b) {
    const d = b.clone().sub(a)
    this.put(this.spindle,mat,a.clone().lerp(b,.5),new V(r,d.length(),r),
      new THREE.Quaternion().setFromUnitVectors(Y,d.normalize()))
  }
  face(mat,p,r,h) {
    this.put(r <= 1 ? this.spindle : this.cylinder,mat,p,new V(r,h,r),this.axle)
  }
  // Each joint includes a plated pad, an alloy fillet on the rear of the
  // board and a trimmed end of the component lead.
  pin(x,y) {
    this.pads.push([x,y])
    this.put(this.bead,this.solder,this.point(x,y,-1.12),new V(.81,.72,.81),reverse)
    this.face(this.silver,this.point(x,y,-1.52),.22,.38)
    this.face(this.solder,this.point(x,y,.9),.59,.26)
  }
  can(x,y,mat) {
    const angle = .14*Math.sin(x*7+y)
    const base = this.point(x,y,2.26)
    const lid = mat || this.paint[(this.pads.length+Math.round(x))%4]
    this.shadows.push([x,y,2.5,2.45])
    this.put(this.case,this.silver,base,unit,this.axle)
    this.face(this.dark,this.point(x,y,2.15),1.69,.32)
    this.put(this.ball,lid,this.point(x,y,6.02),new V(1.58,1.58,.26))
    const tab = this.point(x-4.6,y+3.6,2.55)
    this.put(this.cube,this.silver,tab,new V(1.15,.8,.32),tabTurn)
    for (let i=0;i<3;i++) {
      const t = i*2*Math.PI/3+angle
      const u=x+Math.cos(t)*5, v=y+Math.sin(t)*5
      this.pin(u,v)
      this.wire(this.gold,.17,this.point(u,v,1),this.point(u,v,2.42))
    }
  }
  // Carbon resistors and glass diodes have formed wire ends and individual
  // colour bands. The two drill coordinates also drive the solder-side map.
  axial(x,y,w=0,h=29,style=0) {
    const a = [x-w/2,y-h/2], b = [x+w/2,y+h/2]
    const start=this.point(...a,2.25),end=this.point(...b,2.25)
    const d=end.clone().sub(start)
    const len=d.length()*.61
    const q=new THREE.Quaternion().setFromUnitVectors(Y,d.normalize())
    const center=start.clone().lerp(end,.5)
    const shade = [this.tan,this.ceramic,this.cream,this.steel,this.dark][style]
    const r=style===3 ? 1.41 : style===4 ? 1.8 : .925
    this.put(this.resistor,shade,center,new V(r,len,r),q)
    this.shadows.push([x,y,w?len*.54:1.2,h?len*.54:1.25])
    if (style<3) {
      const first=style===2 ? this.red : this.dark
      const last=style===1 ? this.silver : this.gold
      for (const [offset,color] of [[-.33,first],[-.12,this.oxide],[.06,this.dark],[.34,last]]) {
        const size=(Math.abs(offset)>.3 ? 1.025:.92)*r
        this.put(this.cylinder,color,center.clone().addScaledVector(d,len*offset),new V(size,.57,size),q)
      }
    } else for (const ofs of [-.41,.41]) {
      this.put(this.cylinder,this.silver,center.clone().addScaledVector(d,len*ofs),new V(r*1.02,.62,r*1.02),q)
    }
    this.wire(this.silver,.235,start,end)
    for(const p of [a,b]){
      this.pin(...p)
      this.wire(this.silver,.235,this.point(...p,1),this.point(...p,2.26))
      this.put(this.ball,this.silver,this.point(...p,2.25),new V(.235,.235,.235))
    }
  }

  route(points,width=1.95,side=0) {
    this.routes[side].push([points,width])
  }
  // Gold-plated edge fingers run over the full thickness on both faces.
  comb(a,b,n,y,h) {
    const step=(b-a)/n
    const centers=[]
    for(let i=0;i<n;i++){
      const x=a+(i+.5)*step
      centers.push(x)
      this.contact.push([x-step*.39,y,step*.78,h])
    }
    return centers
  }
  extractor(x,y,sign) {
    const mat = this.control ? this.blue : this.red
    const p=this.point(x,y,1.62)
    const path = new THREE.Shape()
    path.moveTo(-sign*.2,2.3)
    path.lineTo(sign*6.7,.22)
    path.lineTo(sign*20,-3.05)
    path.lineTo(sign*9.7,-3.71)
    path.lineTo(sign*3.5,-3.71)
    path.lineTo(-sign*1.5,.03)
    path.closePath()
    const geo=new THREE.ExtrudeGeometry(path,{bevelSize:.18,bevelThickness:.18,bevelSegments:2,depth:1.25})
    mesh(this.part,geo,mat,p.x,p.y,1.12)
    this.face(mat,p,2.52,1.58)
    this.face(this.silver,this.point(x,y,1.41),.97,3.71)
    this.face(this.dark,this.point(x,y,3.32),.39,.2)
    this.face(this.silver,this.point(x,y,-.9),1.63,.4)
  }

  finish() {
    for(const [geo,materials] of this.batches) for(const [mat,poses] of materials){
      const parts=new THREE.InstancedMesh(geo,mat,poses.length)
      poses.forEach((m,i)=>parts.setMatrixAt(i,m))
      parts.castShadow=parts.receiveShadow=true
      this.part.add(parts)
    }
    const shape = new THREE.Shape(this.outline.map(([x,y])=>{
      const p=this.point(x,y)
      return new THREE.Vector2(p.x,p.y)
    }))
    const ge = new THREE.ExtrudeGeometry(shape,{bevelThickness:.15,bevelSize:.2,
      depth:1.3,bevelSegments:2,curveSegments:5})
    ge.translate(0,0,-.65)
    const {position,normal,uv} = ge.attributes
    for(let i=0;i<position.count;i++){
      const f=normal.getZ(i)
      const yt = this.height-position.getY(i)
      const v = f<-.5 ? this.height+4+yt : f>.5 ? yt : this.height+2
      uv.setXY(i,position.getX(i)/this.width,1-v/(2*this.height+4))
    }
    const mat=material(0xffffff,1,1)
    const size=Math.ceil(2*this.height+4)
    const draw=(density,mask)=>texture(this.width*density,size*density,(ctx,w,h)=>{
      ctx.scale(w/this.width,h/(2*this.height+4))
      ctx.fillStyle=mask?'#008030':'#aa985c'
      ctx.fillRect(0,0,this.width,2*this.height+4)
      for(const back of [false,true]) this.art(ctx,back,mask)
    })
    mat.map=draw(6,false)
    const mask=draw(4,true)
    mask.colorSpace=THREE.NoColorSpace
    mat.roughnessMap=mat.metalnessMap=mask
    mesh(this.part,ge,mat)
  }

  art(ctx,back,mask) {
    ctx.save()
    if(back) ctx.translate(0,this.height+4)
    if(!mask) drawLaminate(ctx,this.width,this.height,back)
    ctx.fillStyle=mask?'#009609':this.tint ?? (this.control?'#21212063':'#14171471')
    ctx.fillRect(0,0,this.width,this.height)
    if(back && this.part.userData.card.id === 'B2' && !mask) {
      ctx.fillStyle='#173f29a1'
      ctx.fillRect(0,0,this.width,this.height)
    }
    const gold = ctx.createLinearGradient(0,0,238,61)
    for(const [stop,tone] of [[0,'#d9b765'],[.19,'#fbdf9f'],[.42,'#d5af60'],[.59,'#ffedb4'],[.75,'#dfb96d'],[1,'#ecc989']]) {
      gold.addColorStop(stop,tone)
    }
    const conductor=mask?'#0046ab':gold
    ctx.lineCap=ctx.lineJoin='round'
    const xy = (x,y)=>{
      const p=this.point(x,y)
      return [p.x,this.height-p.y]
    }
    const path=(points,width=1.85)=>{
      ctx.beginPath()
      ctx.moveTo(...xy(...points[0]))
      for(let i=1;i<points.length;i++)ctx.lineTo(...xy(...points[i]))
      if(!mask){
        ctx.lineWidth=.35*width+.11
        ctx.strokeStyle='#342a1bb4'
        ctx.stroke()
      }
      ctx.strokeStyle=conductor
      ctx.lineWidth=width*.35
      ctx.stroke()
    }
    ctx.fillStyle=conductor
    if (!back) for (const plane of this.planes) {
      ctx.beginPath()
      ctx.moveTo(...xy(...plane[0]))
      for(let i=1;i<plane.length;i++) ctx.lineTo(...xy(...plane[i]))
      ctx.closePath()
      ctx.fill()
    }
    for(const [points,width] of this.routes[back?1:0]) path(points,width)
    ctx.fillStyle=conductor
    for(const [x,y] of this.pads){
      ctx.beginPath()
      ctx.arc(...xy(x,y),.86,0,Math.PI*2)
      ctx.fill()
    }
    for(const [x,y,w,h] of this.contact) {
      const [u,v]=xy(x,y)
      ctx.beginPath()
      ctx.roundRect(u,v,w*this.pitch,h*this.pitch,.38)
      ctx.fill()
    }
    if(!mask && !back) {
      for(const [x,y,w,h] of this.shadows) {
        const [u,v]=xy(x,y)
        for(let i=0;i<4;i++) {
          ctx.fillStyle='rgba(10,8,0,'+(.26-.047*i)+')'
          ctx.beginPath()
          ctx.ellipse(u+.37,v+.45,w+.47*i,h+.45*i,0,0,Math.PI*2)
          ctx.fill()
        }
      }
    }
    ctx.fillStyle=conductor
    for(const [text,x,y,size,angle=0] of back?this.backLabels:this.labels){
      ctx.save()
      ctx.translate(...xy(x,y))
      if(back)ctx.scale(-1,1)
      ctx.rotate(angle)
      ctx.font='bold '+size+'px sans-serif'
      ctx.textAlign='center'
      ctx.fillText(text,0,0)
      ctx.restore()
    }
    ctx.restore()
  }
}
const unit=new V(1,1,1),identity=new THREE.Quaternion()
const reverse=new THREE.Quaternion().setFromAxisAngle(new V(1,0,0),-Math.PI/2)
const tabTurn=new THREE.Quaternion().setFromAxisAngle(new V(0,0,1),-.8)

// Each polyline is a continuous visible strip of foil. Coordinates are
// referenced to the component photograph, including for solder-side art.
function runs(c,lines,width=2,side=0) {
  for(const v of lines) {
    const points=[]
    for(let i=0;i<v.length;i+=2) points.push([v[i],v[i+1]])
    c.route(points,width,side)
  }
}

function flipFlopFoil(c) {
  // Legible pairs on the rear of a 09100-66502 Rev C in the Trinity
  // College collection (TCD-SCSS-T.20121208.016, figures 11 and 18).
  // Pad locations follow the leads. Rear routes are not reconstructed.
  const rearA='13 12 11 10 04 03 02 01 00 50 51 52 53 54 60 61 62 63 64'.split(' ')
  const rearB='25 24 23 22 21 20 30 31 32 33 34 71 72 77 79 40 41 42 43'.split(' ')
  rearA.forEach((a,i)=>{
    const x=115.8+i*32.94
    c.backLabels.push([a,x,94,2.55,Math.PI/2],[rearB[i],x,107,2.55,Math.PI/2])
  })
  const top=c.comb(370,593,22,21,22)
  const left=c.comb(126,311,22,332,19)
  const right=c.comb(507,693,22,332,19)
  c.planes.push([
    [43,329],[54,90],[270,43],[365,42],[269,45],[211,69],[126,86],[73,101],
    [71,151],[63,189],[57,318],[135,318],[138,329]
  ])
  // Top-left fanout. Pads between the connector pins feed the intermediate
  // tracks. The bend moves progressively inwards on the lower tracks.
  const ends=[
    [76,117],[92,117],[110,117],[130,117],[135,118],[146,116],
    [165,115],[179,116],[194,116],[218,117],[235,117],[252,117],
    [268,117],[284,117],[301,117],[317,117],[335,117],[350,117],[366,117]
  ]
  const sources=[375,385,395,400,406,411,416,421,426,431,436,441,446,451,457,462,467,472,477,482,487,492,497,503,508,513,518]
  for(const x of sources) {
    if(top.every(u=>Math.abs(u-x)>2)) c.pads.push([x,49])
  }
  for(const [i,[x,y]] of ends.entries()){
    const a=sources[i], h=45+i*3.66
    const bend=i<13 ? 273+i*.49 : x
    const r=i<13 ? Math.max(x,209-i*1.6) : x
    const b=h+.45*(bend-r)
    const l=Math.min(r-x,Math.max(0,132-i*5))
    const d=i<3 ? 3 : h-52.5
    const line=[[a,top.some(u=>Math.abs(u-a)<2)?41:49],[a,h-d],[a-d,h],[bend,h]]
    if(i<13) line.push([r,b],[r-l,b+l*.17],[x,b+l*.17+r-l-x])
    line.push([x,y])
    c.route(line,1.88)
  }
  runs(c,[
    [125,104,121,112,121,120],[482,49,482,53,419,116],[487,41,487,53,424,116],
    [492,49,492,53,429,116],[497,41,497,53,434,116],
    [503,49,503,53,448,108,448,117],[508,41,508,53,464,97,464,117],
    [513,49,513,55,480,82,480,117],[518,41,518,53,497,71,497,117],
    [523,49,514,98,514,117],[528,41,519,109,519,118],
    [533,49,534,117],[538,41,552,109,552,117],
    [543,49,576,104,576,118],[548,41,582,104,582,118],
    [553,49,591,108,591,114],[558,41,598,105,607,105,610,109,610,117],
    [563,49,600,100,611,100,615,105,615,118],
    [568,41,568,52,606,96,676,96,691,111,691,118],
    [573,49,609,92,683,92,694,103],
    [578,41,578,53,615,88,685,88,692,94,700,94],
    [583,49,614,81],[588,41,616,75,626,81],
    [614,53,626,53,634,56,673,56],[634,70,669,70,687,86,699,86],
    [700,91,710,91,721,106,721,118]
  ],1.95)
  for(let x=523;x<586;x+=10) c.pads.push([x,49])

  // A pair of interleaved transistor rows repeats once per flip-flop.
  for(let i=0;i<20;i++){
    const a=75.5+i*32.92
    const b=85.9+i*32.52
    const x=77+i*33.04
    runs(c,[
      [x,117,x,187,a-3,194,a-3,203,a-8,208,a-8,222,a-3,227,a-3,242],
      [x+3.5,164,x+3.5,187,a+7,193,a+7,209,a+5,214],
      [x+12.5,167,x+12.5,187,a+10,192,a+10,202,a+15,207,a+15,224,a+14,226],
      [x+16.5,117,x+16.5,187,a+17,192,a+21,198],
      [x+20,164,x+20,188,a+24,194,a+24,202,a+19,207,a+19,221,a+22,225,a+22,230],
      [a-3,218,a+5,227,a+5,236,a,241,a,248],
      [a+6,222,a+9,225,a+9,235,a+5,246,a+5,252,b,260],
      [a+14,234,a+14,245,b+8.13,252,b+8.13,260],
      [a+21,230,a+21,240,a+19,245,b+16.26,254,b+16.26,260],
      [a+25,231,a+25,241,a+30,246,a+30,253,b+24.39,260]
    ],1.86)
  }

  // Lower edge pins first follow short paths along the resistor row,
  // then fan into two independent 22-way connectors.
  for(let i=1;i<=7;i++) {
    const x=left[i], y=319.5-i*3.83, u=54+i*8.38
    c.route([[x,340],[x,332],[x-332+y,y],[u,y],[u,290]],2.23)
  }
  runs(c,[
    [left[0],336,130,325],[left[8],336,198,332,158,292,154,292],[left[9],336,206,326,170,290],
    [left[10],336,215,326,180,290],[left[11],336,223,328,186,290],
    [left[12],336,232,317,205,290],[left[13],336,240,308,222,290],
    [left[14],336,249,303,236,290],[left[15],336,254,328,254,290],
    [left[16],336,265,306,271,302,271,290],[left[17],336,274,307,288,307,288,290],
    [left[18],336,282,312,304,312,304,290],[left[19],336,291,316,307,316,321,295,321,290],
    [left[20],336,299,321,311,321,328,296,337,296,337,290],
    [left[21],336,307,326,315,326,334,299,355,299,355,290],
    [right[0],335,511,327,401,327,379,294,370,294,370,290],
    [right[1],335,520,330,512,322,406,322,387,290],
    [right[2],336,528,328,518,318,412,318,396,290]
  ],2.28)
  for(let i=3;i<=9;i++){
    const x=right[i], y=314.5-(i-3)*3.58, u=423+(i-3)*16.5
    c.route([[x,337],[x,332],[x-332+y,y],[u,y],[u,290]],2.13)
  }
  runs(c,[
    [right[10],336,596,333,553,290,524,290],
    [right[11],336,604,332,562,290,542,290],
    [right[12],336,613,332,571,290],[right[13],336,621,317,594,290],
    [right[14],336,630,309,611,290],[right[15],336,638,304,625,290],
    [right[16],336,643,324,643,290],[right[17],336,655,305,660,300,660,290],
    [right[18],336,663,307,676,307,676,290],[right[19],336,672,312,693,312,693,290],
    [right[20],336,681,318,710,318,710,290],[right[21],336,689,324,727,324,727,290],
    [732,290,731,271,731,253]
  ],2.26)
}

function controlFoil(c) {
  c.comb(375,534,15,22,24)
  const left=c.comb(122,313,22,348,21)
  const right=c.comb(515,709,22,348,21)

  // Wide power foils, including the broken-out islands around the
  // oscillator and the wide return beside the extractor.
  c.planes.push(
    [[43,91],[275,45],[377,43],[369,49],[339,49],[337,69],[331,69],
      [331,54],[276,54],[70,95],[55,104],[50,144],[66,155],[64,161],[42,148]],
    [[53,344],[54,319],[58,319],[58,338],[128,338],[131,349],[121,349],[121,344]],
    [[60,332],[60,314],[65,314],[65,331],[135,331],[143,348],[138,348],[131,336],[60,336]],
    [[73,158],[79,158],[79,255],[102,255],[102,259],[73,259]],
    [[448,115],[459,115],[459,132],[457,137],[457,161],[462,165],[462,200],
      [473,207],[474,239],[485,239],[485,244],[497,244],[497,248],[440,248],
      [446,240],[448,226],[448,205],[436,205],[436,173],[448,173],[448,168],
      [438,168],[449,159]],
    [[464,162],[474,170],[474,193],[481,205],[481,231],[496,231],[496,244],
      [478,244],[478,202],[471,198],[471,172]],
    [[462,100],[517,100],[520,105],[520,109],[465,109],[460,132],[454,143],[454,119]],
    [[457,43],[468,43],[468,60],[463,67],[459,76],[457,76],[459,63],[462,58],[462,46],[457,46]]
  )

  // Timing inputs, oscillator taps and the three turns along the top of
  // the right-hand diode banks. Open circles are through connections.
  runs(c,[
    [380,44,374,48,340,48],[391,44,391,53,345,53,341,67,341,104,326,104],
    [402,44,402,50,398,53,391,53],[412,44,407,57,351,57,351,69],
    [423,44,413,63,361,63,361,69,356,75,356,82,347,82,347,75],
    [433,44,423,64,379,64,379,66],
    [444,44,448,48,439,59,443,68,448,68,448,73],
    [455,44,454,58,448,63,452,67,461,67,464,73],
    [476,44,474,52,474,59],[487,44,479,61,479,67],
    [497,44,491,61,491,74],[508,44,508,58],
    [518,44,526,55,591,55,591,46,639,46,644,50],
    [522,44,529,50,586,50,586,42,641,42,644,45],
    [528,44,533,46,581,46,581,37,644,37],
    [665,42,698,42,703,47],[664,24,685,24,685,35,665,35,665,24]
  ],2.8)
  for(const x of [380,391,402,412,423,433,444,455,465,476,487,497,508,518,528]) {
    c.pads.push([x,44])
  }
  runs(c,[
    [65,94,275,53,334,53],[76,98,275,57,332,57,332,65],
    [204,75,241,68,283,68,284,60,327,60,327,64,292,64,292,71],
    [211,76,224,76,229,73,241,73],[167,111,208,105,218,101,237,101,237,117,242,121],
    [218,101,204,108,190,109,178,119,180,128,192,128,192,120,203,120],
    [282,106,276,113,261,113,256,118,277,118,289,128],
    [215,120,215,132,220,137,234,137,234,121],
    [203,118,203,144,194,144,189,139,184,139,179,134,184,129],
    [238,151,207,152,204,147,194,147,186,152,165,152],
    [147,148,178,148,179,145,170,137,158,137,158,121],
    [292,111,292,140,302,149,318,149,318,157],
    [302,124,308,118,318,118,324,111,324,88,309,88,309,74],
    [306,90,306,112,310,112,311,98,319,98,319,109],
    [324,116,318,122,311,122,306,127,306,132],
    [307,141,415,141,426,145,426,159],
    [346,141,346,137,337,137,337,123,342,120,342,108,350,108,354,103,354,95,347,95],
    [346,87,360,87,360,83,383,83,383,66,369,66,366,70],
    [348,90,384,90,384,111,360,107,360,95,383,95],
    [357,111,357,116,383,124,383,138,358,138,358,128],
    [360,112,382,118],[395,82,395,67,419,67,419,83,395,83],
    [395,87,416,87,416,93,423,93],[395,100,396,117,403,117,403,105],
    [414,114,409,121,409,129],[419,96,419,124,413,132,413,139,424,139],
    [440,116,440,107,450,107,457,100,457,74],
    [433,96,449,96,449,79,441,79,437,85,437,94],
    [435,119,435,132,440,136,445,130,445,113,455,109,461,100,461,90,466,86,466,74],
    [433,124,433,136,440,142,440,160],[434,168,446,160,446,145]
  ],2.53)
  // The four runs on the left pass between the preset, ROM and switch
  // lever. The inside one loops back around the vertical resistors.
  runs(c,[
    [57,113,56,140,66,148],[67,120,66,139,73,144,67,180,51,193,47,292,58,292,58,268],
    [77,119,77,139,81,143,77,183,70,188,69,220,64,227,57,227,56,260],
    [67,163,54,177,40,177],[58,218,58,226,63,226,63,194],
    [84,123,103,123,103,160,93,160,93,171,110,171],
    [104,188,98,191,91,191,91,201],[88,208,112,208],
    [88,231,113,231,123,244,157,244],[106,237,98,237,91,245,91,249],
    [164,164,185,164,195,158,202,158,202,164,193,171,183,171,181,175],
    [164,169,156,174,144,174,144,185,157,185,166,191,182,191,189,186,194,186,202,180],
    [148,197,158,197,172,191,180,191,180,241,128,241],
    [176,200,176,236,127,236],[191,193,198,193,204,187,232,187],
    [148,211,159,211,170,206,170,232,146,232],
    [135,230,160,230,164,225],[182,181,193,181,203,174],
    [186,185,193,185,203,177],[189,175,200,169,209,169]
  ],3.11)

  // Centre field below the plug-in networks.
  runs(c,[
    [288,145,296,152,308,152,308,173,303,178,303,202,300,206,300,226],
    [277,153,283,159,297,159,297,169,290,176,272,176,272,188],
    [268,150,276,161,276,170,207,170],
    [219,196,294,196,294,200,289,205,289,207],[263,209,297,209,297,226],
    [260,215,290,215],[256,218,261,211,261,202,273,202],
    [147,248,304,248,306,207,308,201,308,174,318,174,318,168,324,168,324,151],
    [311,249,311,206,314,199,314,180,325,180,325,167,339,167],
    [315,249,315,218,319,214,319,191,325,191,325,196,330,196],
    [318,244,344,244,344,200],[319,239,339,239,339,220,334,216,334,201],
    [348,246,348,199,354,193,354,157,367,157,367,151,390,151,390,157],
    [333,192,333,171,343,171,343,181],[338,188,346,180,346,158,354,158],
    [390,201,400,189,400,166,409,166],[392,221,392,239,439,239,439,227],
    [397,205,406,195,406,189,417,201,417,210],
    [410,186,427,202,427,211,431,215,431,233,406,233,406,220],
    [415,184,433,201,433,215,441,219,441,229],
    [418,179,418,166,430,166,436,160],[421,189,421,170,433,170],
    [470,139,477,161,477,191,481,196,528,196,536,204,536,225],
    [487,138,487,154,491,161,491,173],[494,134,495,155,500,161,500,173],
    [500,135,515,155,523,155,527,162,527,165],
    [506,136,519,150,534,150,544,162,557,162],
    [514,134,522,145,540,145,560,161,573,161],
    [522,136,526,141,552,141,553,82,571,82,572,67,575,67],
    [484,174,537,174,547,181,540,197],[508,166,546,166,546,175,559,181,551,198],
    [513,170,542,170,542,177,553,184,544,201,544,226],
    [483,197,499,216,499,246],[493,198,505,214,505,247],
    [502,198,511,210,511,246],[512,198,516,211,522,198],
    [516,211,516,240,659,240],[527,198,522,211,522,226],
    [570,197,577,212,577,226],[579,198,584,216,584,227]
  ],2.54)
  // Four groups of four on each side of the ROM loom.
  for(const x of [625,688]){
    for(let j=0;j<4;j++){
      const y=51+j*43.84, a=x-16, b=x+16
      runs(c,[
        [a,y+5,a,y-5,b-4,y-5,b,y-1,b,y+4],
        [a,y+5,b,y+5,b,y+15,a,y+15,a,y+26,b,y+26,b,y+37,a,y+37,a,y+32],
        [a,y+5,a+4,y+11,a+11,y+11],
        [a+5,y+26,a+5,y+21,a+11,y+21],[b,y+14,b+4,y+18,b+4,y+31,b,y+35]
      ],1.94)
    }
  }
  runs(c,[
    [575,61,575,175,580,178,580,197],[580,61,580,171,589,171,598,191,603,191],
    [646,70,648,233,659,233],[672,228,710,228,713,299,663,299],
    [661,313,668,313,695,349],[665,224,716,224,720,332,706,350]
  ],2.5)
  for(let i=0;i<5;i++){
    const x=705-i*7, y=233+i*6
    c.route([[666,y],[x,y],[x,277]],2.8)
  }
  runs(c,[[662,285,705,285],[638,264,646,264,646,275,659,275,659,293,648,293]],2.7)

  // Connector escapes. Only the tracks visible on the component side are
  // present. Several adjacent fingers go directly to the solder side.
  runs(c,[
    [left[0],352,124,342,54,342],[left[1],351,128,335,60,335],
    [left[2],352,136,333,63,333,63,313],
    [left[3],352,139,325,71,325,71,287],
    [left[4],352,144,321,77,321,77,287],
    [left[5],352,160,325,148,325],[left[6],352,166,321,111,321,101,311,101,301],
    [left[9],352,205,341,178,317,111,317,103,308],
    [left[10],352,213,339,182,313,112,313,106,307,106,294],
    [left[11],352,222,332,187,305],[left[13],352,240,333,204,304],
    [left[15],352,257,333,224,304],[left[18],352,283,336,244,306],
    [left[19],352,292,327,264,305],[left[20],352,300,319,282,305],
    [116,303,116,286,125,275,125,262],[133,296,147,285],
    [148,297,164,285],[172,296,183,285],[188,289,198,284],
    [204,295,217,285],[221,294,234,284],[244,296,251,285],
    [262,295,267,285],[280,294,284,285],[293,275,293,295],
    [307,274,307,303],[316,275,316,303],[342,275,342,303],
    [410,275,410,303],[425,285,425,308],[442,308,442,285],
    [451,285,451,314,455,314,455,288],[483,295,493,285,493,274],
    [502,295,512,285],[521,295,530,285],[548,295,548,284,538,284],
    [560,295,560,284],[573,295,573,273],[592,295,592,285],
    [611,296,611,284],[630,296,630,275],[644,296,651,285]
  ],2.83)
  const fan=[
    [0,327,342,492,349],[2,363,338,492,347],[3,377,334,492,346],
    [4,390,330,492,345],[5,404,326,492,344],[6,442,322,491,340],
    [7,477,318,497,337],[8,513,318,531,337]
  ]
  for(const [i,x,y,b,t] of fan) {
    const u=right[i]
    const points=i===0 ? [[327,306]] : i<5 ?
      [[x-17,285],[x,309]] : i===5 ? [[404,310]] : [[x-11,307]]
    c.route([...points,[x,y],[b,y],[u,t],[u,353]],2.55)
  }
  runs(c,[
    [352,286,370,310,370,318],[363,285,383,310,383,319],
    [381,286,397,307,397,319],[461,275,461,312],[465,287,471,311],
    [right[10],353,607,343,587,332,544,318,528,317,518,311],
    [right[12],353,625,342,589,325,555,317,537,312],
    [right[13],353,634,339,586,319,575,319,556,312],
    [right[14],353,642,335,606,319,595,319,575,312],
    [right[15],353,652,333,631,330,611,319,596,312],
    [right[16],353,655,333,648,327,630,327,618,318,602,313],
    [right[17],353,656,323,643,323,619,313],
    [right[18],353,659,320,646,320,633,314],
    [right[19],353,663,317,651,317,640,311],
    [right[20],353,667,314,656,314,648,309]
  ],2.23)
}

// B2 and B5. Each cell has a red upright network flanked by a pair of
// TO-18 transistor cans, with staggered lead positions on alternate cells.
function populateFlipFlops(c) {
  c.extractor(55,151,-1)
  c.extractor(731,128,1)
  flipFlopFoil(c)
  c.labels.push(['09100-66502   REV C',357,328,2.02],['DIV 12',358,316,1.62],['hp',656,35,2.8])
  const molding=new RoundedBoxGeometry(2.31,26.7,10.2,2,.66)
  const edge = new RoundedBoxGeometry(.58,24.7,1.3,2,.23)
  const body = material(0x7a1308,.285)
  const lip = material(0xd43b19,.27)
  for(let i=0;i<40;i++) {
    const x=79+i*16.52
    // Alternating orientation clears the paired can leads and foil runs.
    const pos=c.point(x,151,6.62)
    const tilt=new THREE.Quaternion().setFromAxisAngle(Y,.025*Math.sin(i*13))
    c.put(molding,body,pos,unit,tilt)
    c.put(edge,lip,pos.clone().add(new V(.31,0,4.78)),unit,tilt)
    c.shadows.push([x,151,1.45,13.4])
    for(const y of [117,143,163,187]) {
      c.pin(x-2,y)
      c.wire(c.silver,.19,c.point(x-2,y,.91),c.point(x-2,y,1.72))
      c.put(c.cube,c.cream,c.point(x-2.2,y,4.95),new V(.98,.47,.76))
    }
    for(const y of [124,127,134]) {
      c.put(c.cube,c.cream,c.point(x-3.3,y,7.2),new V(.06,.37,1.39))
    }
    const tx=75.5+i*16.46
    const ty=i%2 ? 198 : 214
    c.can(tx,ty)
    c.can(tx,ty+32)
    for (let j=0;j<2;j++) {
      const rx=85.9+(i*2+j)*8.13
      c.axial(rx,275,0,30,(i+j)%5 === 0?1:0)
    }
  }
  for(const [x,y] of [[68,170],[125,90],[160,85],[206,80],[614,67],[626,67],[732,305]]) c.axial(x,y)
  c.can(699,87)
  c.face(c.orange,c.point(670,63,3),5.65,2.1)
  for(const y of [56,70]) c.wire(c.silver,.3,c.point(634,y,2),c.point(666,y,2))
  c.face(c.dark,c.point(74,282,3.5),2.9,5.4)
}

// B1's clock, ferrite ROM, decode networks and driver matrix.
function populateControl(c) {
  c.extractor(44,159,-1)
  c.extractor(729,139,1)
  controlFoil(c)
  c.labels.push(['hp',677,35,3.6],['09100-66551',673,44,1.58],['REV C',723,105,2,Math.PI/2],
    ['OSC',532,61,1.6],['DIV 12',690,337,1.6],['20 A',742,187,1.62],['20 B',742,198,1.62],['20 C',742,209,1.62])
  for(const [x,y,n,delta] of [[93,144,5,24.6],[159,129,5,24.6],[189,119,5,23.5],
    [562,69,5,25],[589,74,5,25],[318,72,3,29],[375,72,3,29],[408,72,3,29]]) {
    for(let i=0;i<n;i++) c.can(x-i*.64,y+i*delta,c.cream)
  }
  for(const [x,y] of [[53,268],[73,267],[214,89],[282,79],[282,104],[353,129],[363,210],[416,211],[439,211]]) c.can(x,y,c.cream)
  for(const [x,n,step] of [[133,12,19.12],[413,2,20],[485,5,20],[584,4,20]]) {
    for(let i=0;i<n;i++) c.can(x+i*step,301)
  }
  for(const [x,y,n,step] of [[56,309,3,8.2],[58,211,2,10],[157,106,2,13],
    [178,90,4,8],[230,88,6,8],[206,135,10,8],[207,174,12,8.55],
    [215,211,6,8.2],[308,176,14,9.55],[330,212,4,9],[382,209,2,13],
    [396,115,3,8.4],[440,87,7,8.2],[441,119,8,9],[486,175,8,8.4],[492,213,11,9]]) {
    for(let i=0;i<n;i++) c.axial(x+i*step,y,0,29,(i+Math.floor(x))%5===0?1:0)
  }
  for(const x of [625,688]){
    for(let i=0;i<16;i++){
      const y=51+i*10.96
      c.axial(x,y,29,0,1)
      c.pin(x-4,y)
      c.pin(x+4,y)
      for(const dx of [-4,4]) c.put(c.ball,c.silver,c.point(x+dx,y,3.14),new V(.57,.5,.45))
    }
  }
  for(const [x,y] of [[112,287],[389,177],[481,81],[464,186]]) c.axial(x,y,0,40,3)
  c.axial(531,112,0,55,4)
  const upright=new RoundedBoxGeometry(3.4,26.5,11.5,2,.55)
  for(const x of [295,331,389,426]) {
    c.put(upright,c.blue,c.point(x,104,7))
    for(const y of [71,84,97,111,125,138]) {
      c.pin(x-3,y)
      c.put(c.cube,c.gold,c.point(x-4.5,y,7),new V(.76,.65,11))
    }
  }
  const can=new RoundedBoxGeometry(7.25,16.8,11.2,4,3.3)
  c.put(can,c.steel,c.point(508,70,6.5))
  c.put(new RoundedBoxGeometry(7.73,17.3,1.04,4,.45),c.silver,c.point(508,70,1.65))
  c.pin(508,58)
  c.pin(508,82)
  const trim=c.point(65,104,3.6)
  c.face(c.ceramic,trim,5.5,5.2)
  c.face(c.copper,c.point(65,104,6.4),2.35,.72)
  c.put(c.cube,c.dark,c.point(65,104,6.9),new V(3.65,.71,.4),tabTurn)
  c.face(c.dark,c.point(124,107,3.5),6.74,4.9)
  c.put(new THREE.TorusGeometry(6.63,.58,6,20),material(0x737e34,.31),c.point(124,107,5.7))
  // The ROM's U-shaped path has 23 transformers across the bottom and
  // three more on each return. Each ring has its own fine sense winding.
  const ring=new THREE.TorusGeometry(2.82,.94,8,18)
  const wrap=new THREE.TorusGeometry(1.01,.16,5,11)
  const turn=new THREE.Quaternion().setFromAxisAngle(Y,Math.PI/2)
  function toroid(x,y,side) {
    const p=c.point(x,y,5.18)
    const q=side ? c.axle : turn
    c.put(ring,c.ferrite,p,unit,q)
    for(let i=0;i<7;i++) {
      const t=.92+i*.28
      const r=q.clone().multiply(new THREE.Quaternion().setFromAxisAngle(Z,t)).multiply(c.axle)
      const center=new V(2.82*Math.cos(t),2.82*Math.sin(t),0).applyQuaternion(q).add(p)
      c.put(wrap,c.copper,center,unit,r)
    }
    for(const sign of [-1,1]) {
      const u=x+(side ? sign*13:0),v=y+(side ? 0:sign*13)
      c.pin(u,v)
      c.wire(c.copper,.22,c.point(u,v,1),c.point(u,v,4.9))
      c.wire(c.copper,.22,c.point(u,v,4.9),p)
    }
  }
  for(let i=0;i<23;i++) toroid(147+i*22.1,262,false)
  for(const [x,y] of [[119,218],[120,181],[121,144],[662,190],[661,135],[660,80]]) toroid(x,y,true)
  const colors=[c.red,c.copper,material(0xe66726,.25,.34),material(0x5d190d,.24,.43)]
  for(let i=0;i<13;i++) {
    const a=i*2.4,r=i*.079
    const dx=Math.sin(a)*r*2.6,dy=Math.cos(a)*r*2.6,z=5.18+Math.sin(a+2.4)*r
    const points = [[121+dx,126,2],[121+dx,140,z],[120+dx,183,z],[119+dx,223,z],
      [123+dx,253+dy,z],[142+dx,262+dy,z],[279,262+dy,z],[459,262+dy,z],
      [630,262+dy,z],[659+dx,252+dy,z],[663+dx,208,z],[662+dx,140,z],
      [660+dx,75,z],[659+dx,50,2]].map(p=>c.point(...p))
    const curve = new THREE.CatmullRomCurve3(points)
    mesh(c.part,new THREE.TubeGeometry(curve,80,.215,5),colors[i%colors.length])
  }
}
const Z = new V(0,0,1)
