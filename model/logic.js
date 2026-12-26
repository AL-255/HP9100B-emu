// Component and etch layouts measured on PA4TIM's two 800 px photographs
// A1corecontrollogic.jpg (B1) and controlboard1.jpg (the twin B2/B5 cards).
// The positions below use the photographs' top-left origin. The small change
// of scale down the photograph is removed before drawing or placing parts.
import * as THREE from 'three'
import { cardZ, tongueY } from './rack.js'
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js'
import { group, material, mesh, texture } from './parts.js'
import { contactShadows, drawLaminate, etchedFinish } from './pcb.js'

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
    const part = this.part = group(frame,id+' '+title,x,tongueY,cardZ)
    part.rotation.y = -Math.PI/2
    part.userData.card = {id,title,description,face:'-X'}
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
    this.holes = []
    this.planes = []
    this.routes = [[],[]]
    this.pads = []
    this.vias = []
    this.contact = []
    this.shadows = []
    this.labels = []
    this.backLabels = []
    this.batches = new Map()
    this.cylinder = new THREE.CylinderGeometry(1,1,1,12)
    this.ball = new THREE.SphereGeometry(1,8,4)
    this.spindle = new THREE.CylinderGeometry(1,1,1,6)
    this.cube = new THREE.BoxGeometry()
    // A concave solder fillet and a shallow meniscus of lacquer on each
    // painted transistor cap. The straight lead remains visible at the tip.
    this.bead = new THREE.LatheGeometry([
      [.85,0],[.76,.085],[.49,.19],[.34,.37],[.265,.59],[.21,.67]
    ].map(([r,h])=>new THREE.Vector2(r,h)),6)
    this.cap = new THREE.LatheGeometry([
      [1.65,0],[1.65,.13],[1.55,.22],[1.28,.26],[.68,.29],[0,.3]
    ].map(([r,h])=>new THREE.Vector2(r,h)),16)
    this.bend = new THREE.TubeGeometry(new THREE.QuadraticBezierCurve3(
      new V(0,-.63,0),new V(),new V(0,0,-.63)),4,.216,6)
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
  pin(x,y,top=1.215) {
    this.pads.push([x,y])
    const solderHeight = 1+.115*Math.sin(3*x+7*y)
    this.put(this.bead,this.solder,this.point(x,y,-.79),new V(.94,solderHeight,.94),reverse)
    this.face(this.silver,this.point(x,y,-1.48),.218,.51)
    this.put(this.bead,this.solder,this.point(x,y,.79),new V(.81,.52,.81),this.axle)
    // One continuous lead from the solder fillet to the bend.
    this.face(this.silver,this.point(x,y,(.955+top)/2),.217,top-.955)
  }
  can(x,y,mat,footprint) {
    const angle = .14*Math.sin(x*7+y)
    const base = this.point(x,y,2.26)
    const lid = mat || this.paint[(this.pads.length+Math.round(x))%4]
    this.shadows.push([x,y,2.5,2.45])
    this.put(this.case,this.silver,base,unit,this.axle)
    this.face(this.dark,this.point(x,y,2.15),1.69,.32)
    this.put(this.cap,lid,this.point(x,y,5.98),unit,this.axle)
    const tab = this.point(x-4.6,y+3.6,2.55)
    this.put(this.cube,this.silver,tab,new V(1.15,.8,.32),tabTurn)
    for (let i=0;i<3;i++) {
      const t = i*2*Math.PI/3+angle
      const lead=[x+Math.cos(t)*5,y+Math.sin(t)*5]
      const [u,v]=footprint?.[i] ?? lead
      this.pin(u,v)
      this.wire(this.gold,.17,this.point(u,v,1),this.point(...lead,2.42))
    }
  }
  // Carbon resistors and glass diodes have formed wire ends and individual
  // colour bands. The two drill coordinates also drive the solder-side map.
  axial(x,y,w=0,h=29,style=0) {
    const a = [x-w/2,y-h/2], b = [x+w/2,y+h/2]
    const start=this.point(...a,2.25),end=this.point(...b,2.25)
    const d=end.clone().sub(start)
    const len=d.length()*.61
    d.normalize()
    // Retain +Z on both vertical and horizontal parts, so both lead
    // bends curve into the PCB even when a footprint is reversed.
    const angle=Math.atan2(-d.x,d.y)
    const q=new THREE.Quaternion().setFromAxisAngle(Z,angle)
    const center=start.clone().lerp(end,.5)
    const shade = [this.tan,this.ceramic,this.cream,this.steel,this.dark][style]
    const r=style===3 ? 1.41 : style===4 ? 1.8 : .925
    this.put(this.resistor,shade,center,new V(r,len,r),q)
    this.shadows.push([x,y,w?len*.54:1.2,h?len*.54:1.25])
    if (style<3) {
      // Leave a gap between bands even on the short control ROM parts.
      const bandWidth=Math.min(.57,len*.14)
      const first=style===2 ? this.red : this.dark
      const last=style===1 ? this.silver : this.gold
      for (const [offset,color] of [[-.33,first],[-.12,this.oxide],[.06,this.dark],[.34,last]]) {
        const size=(Math.abs(offset)>.3 ? 1.025:.92)*r
        this.put(this.cylinder,color,center.clone().addScaledVector(d,len*offset),new V(size,bandWidth,size),q)
      }
    } else for (const ofs of [-.41,.41]) {
      this.put(this.cylinder,this.silver,center.clone().addScaledVector(d,len*ofs),new V(r*1.02,.62,r*1.02),q)
    }
    this.wire(this.silver,.216,start.clone().addScaledVector(d,.63),end.clone().addScaledVector(d,-.63))
    for(const [hole,p,turn] of [[a,start,angle+Math.PI],[b,end,angle]]) {
      this.pin(...hole,1.63)
      this.put(this.bend,this.silver,p,unit,new THREE.Quaternion().setFromAxisAngle(Z,turn))
    }
  }

  via(x,y) {
    this.vias.push([x,y])
  }
  route(points,width=1.95,side=0) {
    this.routes[side].push([points,width])
  }
  // Gold-plated edge fingers run over the full thickness on both faces.
  comb(a,b,n,y,h,bores=[]) {
    const step=(b-a)/n
    const centers=[]
    for(let i=0;i<n;i++){
      const x=a+(i+.5)*step
      centers.push(x)
      this.contact.push([x-step*.39,y,step*.78,h,bores.includes(i)])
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
    // Stow the extractor against the end guide (service manual fig. 30).
    mesh(this.part,geo,mat,p.x,p.y,1.12).rotation.z = -sign*1.14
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
    for(const [x,y,r] of this.holes) {
      const hole = new THREE.Path()
      hole.absarc(x,y,r,0,Math.PI*2,true)
      shape.holes.push(hole)
    }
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
      ctx.fillStyle=mask?'#0f9d12':'#ad9867'
      ctx.fillRect(0,0,this.width,2*this.height+4)
      for(const back of [false,true]) this.art(ctx,back,mask)
    })
    mat.map=draw(6,false)
    etchedFinish(mat,draw(4,true))
    mesh(this.part,ge,mat)
  }

  art(ctx,back,mask) {
    ctx.save()
    if(back) ctx.translate(0,this.height+4)
    if(!mask) drawLaminate(ctx,this.width,this.height,back)
    ctx.fillStyle=mask?'#108209':this.tint ?? (this.control?'#27212bc1':'#231d27b7')
    ctx.fillRect(0,0,this.width,this.height)
    if (!back) this.printFace?.(ctx,mask)
    if(back && this.part.userData.card.id === 'B2' && !mask) {
      ctx.fillStyle='#173f29a1'
      ctx.fillRect(0,0,this.width,this.height)
    }
    const gold = ctx.createLinearGradient(0,0,this.width,this.height*.47)
    for(const [stop,tone] of [[0,'#d9b765'],[.19,'#fbdf9f'],[.42,'#d5af60'],[.59,'#ffedb4'],[.75,'#dfb96d'],[1,'#ecc989']]) {
      gold.addColorStop(stop,tone)
    }
    const conductor=mask?'#ef4ca6':gold
    ctx.lineCap=ctx.lineJoin='round'
    const xy = (x,y)=>{
      const p=this.point(x,y)
      return [p.x,this.height-p.y]
    }
    const path=(points,width=1.85)=>{
      ctx.beginPath()
      ctx.moveTo(...xy(...points[0]))
      for(let i=1;i<points.length;i++)ctx.lineTo(...xy(...points[i]))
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
    for(const [x,y] of this.vias) {
      const [u,v]=xy(x,y)
      ctx.beginPath()
      ctx.arc(u,v,.84,0,2*Math.PI)
      ctx.fill()
      ctx.save()
      ctx.fillStyle=mask?'#008711':'#2e2116'
      ctx.beginPath()
      ctx.arc(u,v,.405,0,2*Math.PI)
      ctx.fill()
      ctx.restore()
    }
    for(const [x,y,w,h,bore] of this.contact) {
      const [u,v]=xy(x,y)
      ctx.beginPath()
      const dx=w*this.pitch, dy=h*this.pitch
      ctx.roundRect(u,v,dx,dy,.39)
      ctx.fill()
      // Longitudinal marks from a spring contact sliding over the plating.
      if (!mask) {
        ctx.save()
        ctx.clip()
        const horizontal=Math.abs(dx)>Math.abs(dy)
        const along=horizontal?dx:dy, across=horizontal?dy:dx
        ctx.translate(u,v)
        if (horizontal) ctx.transform(0,1,1,0,0,0)
        for(let j=0;j<4;j++) {
          const t=Math.sin(x*1.74+y+j*4.9)
          ctx.fillStyle = j%2 ? '#ffe8b778' : '#442c1844'
          ctx.fillRect(across*(.5+t*.21),along*(.05+j*.042),.13,along*(.61+t*.13))
        }
        ctx.restore()
      }
      if (bore) {
        // Small plated vias at the heel of selected edge contacts.
        const [cx,cy]=xy(x+w/2,y+(y<50 ? h-3.7 : 3.7))
        ctx.save()
        for(const [radius,color] of [[.79,'#f8e4ac'],[.59,'#695234'],[.45,'#1e1811']]) {
          ctx.fillStyle=mask ? '#027714' : color
          ctx.beginPath()
          ctx.arc(cx,cy,radius,0,2*Math.PI)
          ctx.fill()
        }
        ctx.restore()
      }
    }
    if(!mask && !back) {
      contactShadows(ctx,spread => {
        for(const [x,y,w,h,rect] of this.shadows) {
          const [u,v]=xy(x,y)
          const rx=w+spread*.85, ry=h+spread*.85
          if(rect) ctx.roundRect(u+.37-rx,v+.45-ry,2*rx,2*ry,.7+spread*.8)
          else {
            ctx.moveTo(u+.37,v+.45)
            ctx.ellipse(u+.37,v+.45,rx,ry,0,0,Math.PI*2)
          }
        }
      })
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
  const left=c.comb(126,311,22,332,19,[0,1,2])
  const right=c.comb(507,693,22,332,19)
  // The circular transfer lands halfway between the connector necks are
  // NOT a second continuation of the finger. Each has its own exit.
  const feeds=[]
  top.forEach((x,i)=>{
    feeds.push([x,41])
    if(i>0 && i<top.length-1 && i!==15 && i!==16){
      const land=(x+top[i+1])/2
      c.via(land,49.6)
      feeds.push([land,49.6])
    }
  })
  // Profile of the plated left edge and the narrow guard beside the
  // oscillator parts. Keep the dark clearance around the first signal.
  c.planes.push([[43,329],[54,90],[267,43],[272,43],[207,72],[74,101],
    [68,145],[56,211],[56,319.5],[136,319.5],[139,329]])
  c.route([[left[1],335],[137,326]],4.6)
  const lead=i=>77+i*16.52
  const tail=i=>62.4+i*8.41
  // controlboard1, x=309. These are the intercepts of individual strips,
  // measured away from the diagonal section and the shadows of the SIPs.
  const levels=[45,48.6,52,55.3,58.6,62,65.35,68.7,72,75.38,78.7,82,85.36,88.7,
    92.1,95.3,98.5,101.7,105,108]
  // The first run joins the wide edge foil. Three adjoining lanes
  // turn under the two small axial parts before reaching the modules.
  const corner=[
    [[208,71],[158,82],[125,88],[125,75.5]],
    [[208,74],[141,90],[126,109.5],[93.5,109.5]],
    [[208,77.5],[143,93],[128,113],[110,113]],
    [[208,81],[145,96.5],[130,116]],
    [[208,84.5],[169,92.5],[160,99.5]],
    [[208,88],[177,96]],
    [[215,89.5],[206,94.5],[193,97]],
    [[215,93.5],[205,101]],
    [[218,94.5],[218,108]]
  ]
  c.route([[125,104.5],[77,103],[77,117]],1.82)
  for(const [i,y] of levels.entries()) {
    const [x,h]=feeds[i], u=lead(i)
    const knee=i<2?41.7:i===2?50.4:52.1
    const stop=x-(y-knee)*1.04
    const route=[[x,h],[x,knee],[stop,y]]
    if(u<274) route.push([274,y])
    if(i<corner.length) route.push(...corner[i])
    else if(u<274) route.push([u,y+(274-u)*.402])
    else route.push([u,y])
    if(i!==0) route.push([u,117])
    c.route(route,1.64)
  }
  // Traces leave the diagonal fan one by one. There is a conspicuous
  // space below the orange capacitor. The last contacts dogleg around it.
  for(let i=20;i<32;i++) {
    const [x,h]=feeds[i], u=lead(i)
    const y=i===20 ? 111.5 : 53+Math.abs(x-u)*.99
    const a=Math.max(u,x-(y-53)*1.04)
    const path=[[x,h],[x,53]]
    if(u<x && a>u) path.push([a,y])
    path.push([u,y],[u,117])
    c.route(path,1.65)
  }
  for(let i=32;i<38;i++) {
    const [x,h]=feeds[i],u=lead(i),y=[99,95.4,91.8,88.2,84.9,78.1][i-32]
    const bend=Math.min(u-8,x+(y-53)*1.04)
    c.route([[x,h],[x,53],[bend,y],[u-8,y],[u,Math.min(y+14,115)],[u,117]],1.63)
  }
  const branch=feeds[38][0]
  c.route([[branch,49.6],[branch,53],[branch+22,74],[682,74],[696.5,91.33],
    [lead(38),104],[lead(38),117]],1.63)
  const entry=feeds[39][0]
  c.route([[entry,41],[entry,53],[entry+18,70],[634,70]],1.64)
  runs(c,[[614,52.5,626,52.5,634,56],[634,70,685,70,696.5,82.67],[704,87,706,92,721,109,lead(39),117]],1.8)
  // Paired red networks, four transistors and four resistor tails per
  // cell. Use the actual pin coordinates for the landings. Move along
  // each side of the cans instead of cutting across the adjacent legs.
  for(let i=0;i<40;i++) {
    const x=lead(i), a=75.5+i*16.67, b=74.5+i*16.78
    const y=i%2?198:214, rx=tail(2*i+1)
    c.route([[x,163],[x,187],[a-2.5,y-4.33]],1.69)
    c.route([[a+5,y],[a+6.6,y+2],[a+6.6,y+18],[b+5,y+29],[b+5,y+32]],1.73)
    c.route([[a-2.5,y+4.33],[a-5.1,y+8],[a-5.1,y+19],[b-2.5,y+23],[b-2.5,y+27.67]],1.68)
    c.route([[b+5,y+32],[b+5,y+38],[rx,256],[rx,260]],1.78)
    if(i){
      const r=tail(2*i)
      // Delay the inward bend until past the previous can's right lead.
      const path=[[b-2.5,y+36.33],[b-5.2,y+40]]
      if(i%2) path.push([b-8.3,250.5])
      path.push([r,256.5],[r,260])
      c.route(path,1.72)
    }
  }
  // Fan-out measured at the gap between the last resistor row and
  // the lower combs. The inner tracks step around the part number.
  const lower=(pins,i,j,...bends)=>{
    c.route([[pins[i],335],[pins[i],332],...bends,[tail(j),290]],2.02)
  }
  for(const [i,j,y,x] of [[3,1,317.1,144],[4,2,313.9,151],[5,3,310.5,156],
    [6,5,307,160],[7,7,303.5,164],[8,9,300.2,169],[9,11,296.6,174],[10,13,293.4,178]]) {
    lower(left,i,j,[x,y],[tail(j),y])
  }
  lower(left,11,15,[tail(15),293])
  for(const [i,j,y] of [[12,17,317],[13,19,308],[14,21,302],[15,23,326]]) {
    lower(left,i,j,[left[i],y],[tail(j),y-(left[i]-tail(j))])
  }
  for(const [i,j,y] of [[16,25,302],[17,27,306.6],[18,29,311]]) {
    lower(left,i,j,[left[i],y],[tail(j),y])
  }
  lower(left,19,31,[left[19],316],[307,316],[tail(31),295])
  lower(left,20,33,[left[20],321],[310,321],[329,294],[tail(33),294])
  lower(left,21,35,[left[21],327],[314,327],[334,297],[tail(35),297])
  const levelsR=[327,323.8,320.6,317.4,314.2,311,307.8,304.6,301.4,298.2]
  for(const [i,y] of levelsR.entries()){
    const j=37+i*2, x=right[i]-(332-y)
    if(i<3) lower(right,i,j,[x,y],[400+i*6,y],[tail(j)+6,294],[tail(j),294])
    else lower(right,i,j,[x,y],[tail(j),y])
  }
  lower(right,10,57,[tail(57)+10,294],[tail(57),294])
  lower(right,11,59,[tail(59),292])
  lower(right,12,61,[tail(61),296])
  for(const [i,j,y] of [[13,63,321],[14,65,313],[15,67,304],[16,69,324]]){
    lower(right,i,j,[right[i],y],[tail(j),y-(right[i]-tail(j))])
  }
  for(const [i,j,y] of [[17,71,299.5],[18,73,305.6],[19,75,311.4],[20,77,317.6],[21,79,324.5]]){
    lower(right,i,j,[right[i],y],[tail(j),y])
  }
}

function controlFoil(c) {
  const foil=(width,...tracks)=>runs(c,tracks,width)
  const eyes=(...points)=>{for(const point of points) c.via(...point)}
  const top=c.comb(375,534,15,22,25,Array.from({length:15},(_,i)=>i))
  const left=c.comb(122,313,22,348,21,Array.from({length:22},(_,i)=>i))
  const right=c.comb(515,709,22,348,21,[1,9,11])
  // Reference coordinates are from the component side of the B1 card.
  // The broad foil at the upper left forks around the preset.
  c.planes.push(
    [[43,91],[276,45],[376,44],[373,50],[339,50],[339,69],[333,69],[333,53],
      [276,53],[67,97],[54,104],[51,142],[61,152],[67,152],[67,158],[59,158],[43,146]],
    [[48,193],[66,179],[73,144],[78,145],[76,183],[54,196],[51,266],[47,266]],
    [[71,185],[80,185],[78,254],[88,254],[91,258],[73,258],[74,190],[65,190]],
    [[82,199],[86,197],[86,231],[98,231],[101,228],[114,228],[114,233],[103,233],
      [98,236],[86,236],[86,253],[81,253]],
    [[127,236],[176,236],[176,191],[185,191],[185,193],[181,197],[181,242],[128,242]],
    [[177,111],[208,105],[218,99],[219,103],[210,110],[184,113]],
    [[284,59],[328,59],[328,65],[292,65],[292,71],[286,71]],
    [[307,141],[420,141],[427,145],[427,159],[422,159],[422,148],[307,148]],
    [[369,78],[386,78],[386,85],[358,85],[358,82],[366,82]],
    [[394,80],[420,80],[420,85],[394,85]],
    [[449,143],[460,134],[462,112],[466,107],[468,101],[519,101],[519,109],
      [468,109],[463,130],[458,139],[458,159],[462,164],[462,202],[473,206],
      [473,239],[485,239],[485,244],[497,244],[497,248],[441,248],
      [447,240],[447,206],[436,206],[436,174],[448,174],[448,166],[438,166],[449,158]],
    [[462,157],[474,169],[474,198],[479,203],[479,231],[496,231],[496,244],
      [477,244],[477,204],[470,200],[470,173],[462,166]],
    [[459,44],[468,44],[468,60],[464,68],[459,76],[456,74],[461,59],[461,46]],
    [[553,60],[575,60],[575,65],[557,65],[557,84],[570,84],[570,90],[557,90],[557,147],[552,147]],
    [[578,88],[592,88],[592,91],[583,91],[583,170],[578,170]])
  // Top timing connector and the perimeter rail.
  foil(2.75,
    [top[0],44,373,49,339,49],[top[1],44,391,53,345,53,342,62,342,76,347,79],
    [top[3],44,407,57,351,57,351,71],[top[4],44,414,61,361,61,361,75,355,81],
    [top[5],44,423,64,371,65,371,75],
    [top[6],44,448,48,439,59,442,65,448,69,448,73],
    [top[7],44,454,57,449,62],[top[9],44,474,53,474,61],
    [top[10],44,480,61],[top[11],44,491,61],
    [top[12],44,513,48,521,55,591,55,591,46,638,46,644,50,648,233,659,233],
    [top[13],44,525,50,586,50,586,42,640,42,651,52,651,80,647,80],
    [top[14],44,533,46,581,46,581,37,644,37,650,43],
    [65,98,275,56,332,56,332,64,328,71],[170,113,183,109,207,104],
    [204,75,226,71,271,71,277,74],[212,93,220,98,223,103],
    [238,102.5,239,111,239,120],[266,103,266,113,277,113,280,108])
  eyes([355,81],[347,79],[351,71],[449,62],[474,61],[491,61],[650,43],
    [170,113],[207,104],[223,103],[266,103])
  // Three runs between the left trimmer and the vertical switch array.
  foil(2.89,
    [57,111,56,140,66,148],[64,114,65,139,73,144],
    [78,118,78,139,82,143,77,186],[73,144,68,180,51,193,47,292,56,292],
    [58,226,58,228,68,228,68,226],[58,228,56,266],
    [84,122,103,122,103,140,98,144],[82,143,84,144,86,151,91,149],
    [85,198,92,196,99,193,107,193],[96,219,98,221,105,213,111,213],
    [90,238,96,238,101,235,106,235],
    [134,144,146,145,156,151],[137,170,146,170,157,174],
    [137,194,145,194,157,198],[137,210,145,210,157,226],
    [156,151,165,151,185,151,194,151,202,151,202,159,206,159],
    [157,174,171,169,194,169,200,163,206,159],
    [157,198,171,188,194,188,206,188],
    [157,226,169,226,169,198,176,198],
    [183,181,193,181,206,171],[183,193,192,193,199,188],
    [164,137,171,137,178,146,185,146],[185,122,193,122,193,120,206,120],
    [186,140,195,140,195,133,206,133],[176,200,176,236,131,236])
  eyes([57,111],[66,148],[64,114],[78,118],[84,122],[80,144],
    [107,193],[111,213],[106,235],[137,170],[137,194],[137,210],
    [164,137],[183,181],[176,200],[131,236])
  // Small channels formed in the copper around the four vertical modules.
  foil(2.2,
    [206,120,206,149,211,153,247,153,247,149],
    [262,149,265,155,265,159],[278,149,284,154,284,159],
    [292,138,300,151,307,151,307,174,302,179,302,198],
    [302,129,317,118,317,111],[307,102,307,115],[307,90,307,96,324,96],
    [307,90,322,88,324,72],[316,76,308,76,308,73],[317,111,328,111],
    [338,128,343,123,343,109,350,109,356,103,356,98],
    [340,87,355,87,360,86,383,86,383,79],[343,91,361,91,361,107,382,112],
    [356,112,356,117,364,120,372,133],[360,113,380,120,386,125],
    [350,133,351,137,382,137,382,133],
    [395,88,416,88,416,91],[396,97.5,396,117,404,117,404,97.5],
    [412.8,119.5,404.4,119.5],[420,101,420,119.5,413,119.5],
    [435,96,448,96,448,86,442,83,442,73],
    [435,117,435,103,446,103,454,95,451,83],
    [449,107,452,109,459,100,458,83,450,69],
    [435,117,435,134,441,136.5],[440,143,440,158,432,161])
  eyes([302,198],[302,129],[317,111],[307,102],[307,115],[307,90],[324,96],
    [308,73],[338,128],[356,98],[340,87],[383,79],
    [343,91],[382,112],[356,112],[360,113],[382,133],[395,88],[416,91],
    [420,101],[435,96],[435,117],[451,83],[450,69],[440,143])
  // Centre channels between the groups of solder lands.
  foil(2.52,
    [206,171,301,171,301,159],[206,188,254,188,254,184,302,184],
    [218,198,225,195,252.8,196.5],[253,197,261,194,298,194,298,226],
    [261,226,264,215,290,215,290,226],[261,226,273,226],
    [131,246,305,246,305,204,307,198,307,178,312,173,310,161],
    [310,249,310,208,314,202,314,174,325,174,325,170,344,170,344,159],
    [315,249,315,219,320,218,320,183,324,183,330,197],
    [317,244,344,244,348,198],[319,239,340,239,340,220,334,218,330,198],
    [348,249,348,197,352,193,352,154,371,154],
    [328,189,334,189,334,180,340,192,344,193],
    [320,151,406,151,409,153],[396,159,400,166,409,166],
    [395,224,393,239,436,239,436,223,439,216],
    [386,198,395,184,396,159],[395,210,402,195,405,190,417,201,420,209],
    [413,188,427,202,427,211,431,215,431,233,409,233,409,221],
    [422,188,433,201,433,215,437,216],
    [413,188,413,170,430,170,430,161],[422,188,422,177,430,177,430,188])
  eyes([290,226],[273,226],[131,246],[310,249],[315,249],
    [317,244],[319,239],[371,154],[320,150],[409,153],[409,166],
    [386,198],[395,210],[409,221])
  // Oscillator, clock outputs and four-way diode banks.
  foil(2.8,
    [470,138,478,160,478,190,484,194,535,194,535,198],
    [487,138,487,154,486,160],[494,138,494,155,502,160],
    [504,138,514,155,523,155,527,160],
    [512,138,519,150,534,150,544,163,550,163,550,176,558,180,554,198],
    [520,138,522,145,540,145,558,160,575,160],
    [522,137,526,141,553,141],[575,60,575,175,580,178,580,198],
    [580,60,580,170,592,170,599,191,609.5,193],
    [486,188,486,174,539,174,547,181,537,198],
    [511,160,512,167,545,167,545,176,553,182,545,199],
    [479,198,499,216,500.72,249],[493,198,505,214,505,247],
    [502,198,511,210,511,246],[512,198,516,211,522,198],
    [516,211,516,240,659,240],[527,198,522,211,522,226],
    [547,226,547,219,572,219,572,226])
  eyes([575,60],[479,198],[478,190],[580,60],[512,198],[522,198],
    [505,247],[511,246],[659,240],[522,226])
  for(const x of [624,688]){
    const a=x-14.5, b=x+14.5
    for(let i=0;i<16;i++){
      const y=51+i*10.96
      foil(1.84,[a,y,a,y+5,b,y+5,b,y])
    }
  }
  // Five staggered runs emerging from under the return loom feed
  // plated holes next to the row of group select drivers.
  foil(2.28,
    [665,42,705,42,714,82,720,332,right[21],350],
    [671,227,710,227,713,299,663,299],
    [662,285,705,285,704,233,659,233],
    [659,240,698,240,699,277],
    [641,245,690,245,692,277],
    [633.74,249,683,250,684,277],
    [637,256,675,256,677,277],
    [638,264,646,264,646,275,659,275,659,293,649,293,649,298])
  eyes([665,42],[671,227],[659,233],[699,277],[641,245],[692,277],
    [684,277],[637,256],[677,277],[638,264])
  // Through connections along the driver row. The centre of each can is
  // offset from the two rows of eyes, and only one bank has a fan to the
  // edge connector. The drills immediately above the cans are distinct
  // from their soldered leads.
  eyes([153,329],[148,325],[104,291],[123,285],
    [147,285],[164,285],[181,285],[198,285],[216,285],[233,285],[251,285],
    [267,285],[285,285],[303,285],[315,313],[315,318],[322,285],[334,285],[351,286],
    [345,285],[353,313],[353,319],[366,285],[372,313],[372,319],[381,285],
    [383,313],[383,319],[396,285],[397,313],[397,319],[412,285],[420,285],[434,285],
    [443,285],[452,285],[456,313],[461,311],[470,285],[470,313],
    [487,285],[504,285],[513,285],[523,285],[532,285],[542,285],[554,285],
    [563,285],[582,285],[593,285],[603,285],[612,285],[621,285],
    [641,285],[651,285],[658,285],[663,285],[663,299])
  foil(3.0,
    [131,298,131,294,147,285],[148,298,148,294,153,290,164,285],
    [171,298,171,295,177,295,181,285],[186,299,186,294,198,285],
    [202,299,202,292,206,289,216,285],[220,299,220,292,224,289,233,285],
    [240,299,240,292,243,289,251,285],[262,299,267,285],
    [282,299,285,285],[298,298,298,275,301,275],[308,298,308,274,301,275],
    [323,298,322,285],[340,298,338,287,334,285],[345,298,345,285],
    [351,286,357,289,372,313],[366,285,383,308,383,313],
    [381,285,383,286,390,290,390,311],
    [396,285,397,290,397,313],
    [405,299,409,289,412,285],[424,299,428,290,434,285],
    [479,299,479,290,487,285],[498,299,498,290,504,285],
    [519,299,519,290,523,285],[544,300,544,285,542,285],[565,300,565,285,563,285],
    [581,299,582,285],[600,300,603,285],[620,300,621,285],[638,299,641,285])
  eyes([359,275],[374,275],[614,309],[634,309])
  // Separate wide rails at the lower left. Contacts run to the resistor
  // ends and two small through holes beside the first driver.
  foil(5.4,[left[0],353,124,342,55,342,56,321.5],[left[1],353,130,334,62,334,63.5,321.5],
    [left[2],353,134,327,70,327,72,271])
  foil(2.96,
    [left[3],352,140,322,109,322,99,309,99,291],
    [left[4],352,153,329],[left[5],352,165,326,154,322,148,325],
    [left[6],352,166,322,151,318,111,318,104,309,108,299,104,291],
    [left[9],352,205,341,179,321,151,314,112,314,109,309,112,306],
    [left[10],352,213,339,175,309],[left[11],352,222,332,192,309],
    [left[13],352,240,333,210,309],[left[15],352,257,333,232,309],
    [left[18],352,283,336,251,309],[left[19],352,292,327,270,309],
    [left[20],352,300,319,288,309],
    [327,309,327,342,490,342,right[0],349,right[0],353],
    [315,309,315,313],[315,318,315,313],[345,298,349,302,353,310,353,313],[353,313,353,319],
    [372,313,372,319],[383,313,383,319],[397,313,397,319],
    [460,275,460,310,456,313],[470,313,462,287,461,274])
  // The central ribbon has a pitch of just under four source pixels.
  // Following the bends individually keeps a clear gap between its tracks.
  foil(2.35,
    [345,286,345,290,351,291,363,310,363,334,366,338,490,338,right[2],347,right[2],353],
    [359,275,359,288,378,308,378,334,491,334,right[3],345,right[3],353],
    [374,275,374,288,390,311,390,330,492,330,right[4],343,right[4],353],
    [391,275,404,288,404,301,404,326,494,326,right[5],341,right[5],353],
    [438,309,442,312,442,323,496,323,right[6],339.5,right[6],353],
    [452,285,450,289,450,320,498,320,right[7],337.5,right[7],353])
  foil(1.9,
    [right[8],353,590,335,500,315.5,480,315.5,474,306,470,285],
    [right[10],353,607,340,590,331,515,315,505,309],
    [right[12],353,625,343,590,327,530,313,524,309],
    [right[13],353,634,340,596,322,584,322,550,311],
    [right[14],353,642,338,603,318,589,318,570,309],
    [right[15],353,652,334,644,334,606,315,593,315,584,309],
    [right[16],353,654,330,643,330,610,312,604,309],
    [right[17],353,656,326,644,326,614,309],
    [right[18],353,660,322,645,322,625,310],
    [right[19],353,662,318,651,318,634,309],
    [right[20],353,668,313,652,313,647,309])
}

// B2 and B5. Each cell has a red upright network flanked by a pair of
// TO-18 transistor cans, with staggered lead positions on alternate cells.
function populateFlipFlops(c) {
  c.extractor(55,151,-1)
  c.extractor(731,128,1)
  flipFlopFoil(c)
  c.labels.push(['09100-66502   REV C',357,328,2.02],['DIV 12',358,316,1.62],['hp',656,35,2.8])
  // The red networks stand on their leads. The thin parting ridge runs
  // along the dipped edge, with a pale transfer on the wider side.
  const molding=new RoundedBoxGeometry(1.72,27.4,8.75,2,.74)
  const edge=new RoundedBoxGeometry(.44,25.5,.73,1,.21)
  const body=material(0x690e06,.255,.04)
  const lip=material(0xa21a0b,.24,.08)
  const print=material(0xffefc0,.58)
  print.map=texture(512,112,(ctx,w,h)=>{
    ctx.fillStyle='#f9deb0'
    ctx.font='bold italic 54px serif'
    ctx.fillText('hp',11,61)
    ctx.strokeStyle='#edd3a6'
    ctx.lineWidth=3
    ctx.strokeRect(5,9,71,66)
    ctx.font='bold 27px monospace'
    ctx.fillText('MADE IN U.S.A.',94,49)
    ctx.fillRect(95,64,224,2)
    ctx.fillRect(14,87,22,4)
    ctx.fillRect(41,87,5,4)
    ctx.fillRect(w-30,h/2,9,26)
  })
  print.alphaTest=.36
  const legend=new THREE.PlaneGeometry(20.8,4.55)
  const sides=[-1,1].map(sign=>new THREE.Quaternion().setFromAxisAngle(Y,sign*Math.PI/2)
    .multiply(new THREE.Quaternion().setFromAxisAngle(Z,-Math.PI/2)))
  for(let i=0;i<40;i++) {
    const x=85.4+i*16.29
    const pos=c.point(x,150.6,6.08+.085*Math.cos(i*11))
    const tilt=new THREE.Quaternion().setFromAxisAngle(Y,.032*Math.sin(i*13))
    const local=(dx,dy,dz)=>new V(dx,dy,dz).applyQuaternion(tilt).add(pos)
    c.put(molding,body,pos,unit,tilt)
    c.put(edge,lip,local(.06,0,4.12),unit,tilt)
    for(let face=0;face<2;face++){
      c.put(legend,print,local(face ? .96 : -.96,.4,.1),unit,tilt.clone().multiply(sides[face]))
    }
    c.shadows.push([x,151,1.32,13.9])
    for(const y of [117,143,163,187]) {
      const u=77+i*16.52
      const knee=c.point(u,y,1.48)
      const end=local(-.36,(150.6-y)*c.pitch,-3.7)
      c.pin(u,y)
      c.wire(c.silver,.19,c.point(u,y,.9),knee)
      c.wire(c.silver,.19,knee,end)
      c.put(c.ball,c.solder,end,new V(.42,.33,.54))
    }
    // Paint dab at the upper corner and the folded lead on the mould line.
    c.put(c.ball,c.cream,local(-.37,11.65,4.08),new V(.18,.44,.16),tilt)
    c.wire(c.gold,.115,local(-.86,11,-3),local(-.86,11,-1.55))
    const tx=75.5+i*16.67, ty=i%2 ? 198 : 214
    c.can(tx,ty)
    c.can(74.5+i*16.78,ty+32)
    for(let j=0;j<2;j++) {
      if(i===0 && j===0) continue
      const rx=62.4+(i*2+j)*8.41
      c.axial(rx,275,0,30,(i+j)%4===0?0:1)
    }
  }
  for(const [x,y,k] of [[68,170,0],[125,90,0],[160,85,1],[206,80,1],
    [614,67,0],[626,67,1],[732,305,1]]) c.axial(x,y,0,29,k)
  c.can(699,87)
  // Tilted, dipped ceramic with the leads formed flat along the board.
  const disk=c.point(670,63,4.4)
  const tilt=new THREE.Quaternion().setFromAxisAngle(new V(.68,.73,0),.72)
  c.put(c.ball,material(0xb53e1b,.29),disk,new V(7.1,5.94,1.93),tilt)
  for(const y of [56,70]) {
    c.pin(634,y)
    c.wire(c.silver,.29,c.point(634,y,1),c.point(634,y,2))
    c.wire(c.silver,.29,c.point(634,y,2),c.point(652,y,2))
    c.wire(c.silver,.29,c.point(652,y,2),c.point(666,y,4.4))
  }
  c.shadows.push([670,63,6.1,4.8])
  c.can(59,198)
  c.can(61,285,c.steel)
}

// B1's clock, ferrite ROM, decode networks and driver matrix.
function populateControl(c) {
  c.extractor(44,159,-1)
  c.extractor(729,139,1)
  controlFoil(c)
  c.labels.push(['hp',677,35,3.6],['09100-66551',673,44,1.58],['REV C',723,105,2,Math.PI/2],
    ['OSC',532,61,1.6],['20 A',742,187,1.62],['20 B',742,198,1.62],['20 C',742,209,1.62])
  const ochre=material(0xc6955e,.31,.23)
  for(const [x,y,n,delta] of [[93,144,5,24.6],[159,129,5,24.6],[189,119,5,23.5],
    [563,69,5,25],[589,74,5,25]]) {
    for(let i=0;i<n;i++) c.can(x-i*.64,y+i*delta,x<170?undefined:ochre)
  }
  for(const [x,y] of [[53,268],[73,267],[214,89],[282,79],[282,104],[319,72],[313,129],
    [353,129],[374,72],[374,100],[375,129],[408,74],[408,129],[363,210],[416,211],[439,211]]) {
    c.can(x,y,x===53?c.red:ochre)
  }

  // Each driver has staggered lead positions. The outer pads angle
  // towards the row of eyelets that carries the signals to the reverse.
  const drivers=[
    [134,131,136],[151,148,154],[169,170,175],[188,186,192],[206,202,210],
    [226,220,232],[246,240,251],[266,262,270],[285,282,288],[303,298,315],
    [326,323,327],[344,340,350],[413,405,418],[434,424,438],[485,479,489],
    [504,498,505],[524,519,524],[549,544,550],[568,565,570],[584,581,584],
    [609,600,604],[629,620,625],[646,638,647]
  ]
  for(const [x,u,v] of drivers) {
    c.can(x,301,undefined,[[x+5,298],[v,309],[u,299]])
  }
  for(const [x,y,n,step] of [[56,307,2,7.5],[58,211,2,10],[157,106,2,13],
    [178,90,4,8],[230,88,6,8],[206,135,10,8],[207,174,12,8.55],
    [220,211,6,8.2],[310,176,4,8],[396,175,5,8.6],[330,212,4,9],[382,209,2,13],
    [440,87,4,8.2],[441,122,3,8],[470,123,7,8.4],[486,175,8,8.4],
    [493,213,2,8],[528,213,4,9],[572,213,2,9]]) {
    for(let i=0;i<n;i++) c.axial(x+i*step,y,0,29,(i+Math.floor(x))%3?1:0)
  }
  for(const x of [396,404.4,412.8]) c.axial(x,108.5,0,22,1)
  c.axial(277.5,212,25,0)
  c.axial(298,212,0,28,1)
  c.axial(98,305,0,28,1)
  c.axial(90,306,0,26,1)
  c.axial(83,307,0,24,1)
  // Each row carries two short parts. The U of foil beneath them
  // connects their two outside pads, leaving the middle pair separate.
  for(const x of [624,688]){
    for(let i=0;i<16;i++){
      const y=51+i*10.96
      c.axial(x-9.5,y,10,0,1)
      c.axial(x+9.5,y,-10,0,1)
    }
  }
  for(const [x,y] of [[112,287],[481,81],[464,186]]) c.axial(x,y,0,40,3)
  for(const x of [344,355,367,378,389]) c.axial(x,176,0,34,1)
  const amber=material(0x7f3b10,.3)
  // Edge-on dipped capacitor alongside the crystal can.
  c.put(c.ball,amber,c.point(531,112,8.35),new V(2.38,8.2,7.64))
  c.shadows.push([531,112,2.8,8.3])
  for(const y of [102,121]) {
    c.pin(531,y)
    c.wire(c.silver,.24,c.point(531,y,1),c.point(531,y,3.8))
  }
  const upright=new RoundedBoxGeometry(2.05,26.5,10.8,2,.55)
  const phenolic=material(0x541613,.32,.06)
  for(const x of [295,331,389,426]) {
    c.put(upright,phenolic,c.point(x,104,6.8))
    c.shadows.push([x,104,1.45,13.3])
    for(const y of [71,84,97,111,125,138]) {
      c.pin(x-3,y)
      c.wire(c.gold,.19,c.point(x-3,y,1),c.point(x-3,y,4.6))
      c.put(c.cube,c.gold,c.point(x-3,y,4.3),new V(.22,.47,2.17))
    }
  }
  const can=new RoundedBoxGeometry(7.25,16.8,11.2,4,3.3)
  c.put(can,c.steel,c.point(508,70,7.05))
  c.put(new RoundedBoxGeometry(7.73,17.3,1.04,4,.45),c.silver,c.point(508,70,1.65))
  c.shadows.push([508,70,3.92,8.75])
  for(const y of [58,82]) c.pin(508,y)

  const trim=c.point(65,104,3.6)
  c.face(c.ceramic,trim,5.5,5.2)
  c.face(c.copper,c.point(65,104,6.4),2.35,.72)
  c.put(c.cube,c.dark,c.point(65,104,6.9),new V(3.65,.71,.4),tabTurn)
  for(let i=0;i<3;i++) {
    const t=i*2*Math.PI/3
    c.face(c.solder,c.point(65+12*Math.cos(t),104+12*Math.sin(t),6.2),.53,.62)
  }
  c.face(c.dark,c.point(124,107,3.5),6.74,4.9)
  c.put(new THREE.TorusGeometry(6.63,.58,6,20),material(0x737e34,.31),c.point(124,107,5.7))
  c.put(c.cube,c.ceramic,c.point(124,107,6.95),new V(3.12,11.8,1.95))
  c.put(c.cube,c.silver,c.point(124,107,8),new V(.51,9.6,.25))
  controlRom(c)
}

// The U-shaped ROM has 23 cores along the lower edge and three at
// either end. Use one continuous helical winding geometry on every core.
function controlRom(c) {
  const radius=3.06, height=5.75
  const ring=new THREE.TorusGeometry(radius,1.13,9,20)
  const ferrite=material(0x141112,.24,.23)
  const enamel=material(0x571711,.21,.31)
  const lacquer=material(0x30100c,.235,.38)
  const resin=material(0x211a16,.34,.085)
  const turn=new THREE.Quaternion().setFromAxisAngle(Y,Math.PI/2)
  class Winding extends THREE.Curve {
    getPoint(t,p=new V()){
      const a=.08*Math.PI+t*1.84*Math.PI
      const b=t*32*Math.PI
      const r=radius+1.24*Math.cos(b)
      return p.set(Math.cos(a)*r,Math.sin(a)*r,1.24*Math.sin(b))
    }
  }
  const winding=new THREE.TubeGeometry(new Winding(),144,.155,5)
  const clips=new RoundedBoxGeometry(3.19,2.26,2.36,1,.35)
  const anchors=new RoundedBoxGeometry(3.92,8.17,1.32,1,.35)
  const bind=new THREE.TorusGeometry(1.57,.18,5,14)
  function toroid(x,y,side=false) {
    const p=c.point(x,y,height)
    const q=side?c.axle:turn
    c.put(ring,ferrite,p,unit,q)
    c.put(winding,enamel,p,unit,q)
    c.shadows.push([x,y,side?5.4:2.3,side?2.3:5.4])
    // Folded insulating saddles keep the wires clear of the etched face.
    const mount=side?new THREE.Quaternion().setFromAxisAngle(Z,Math.PI/2):identity
    c.put(anchors,resin,c.point(x,y,1.58),unit,mount)
    for(const sign of [-1,1]) {
      const u=x+(side?sign*13:0), v=y+(side?0:sign*13)
      const seat=c.point(x+(side?sign*8:0),y+(side?0:sign*8),2.58)
      const eye=c.point(u,v,2)
      c.put(clips,ferrite,seat,unit,mount)
      c.pin(u,v)
      c.wire(c.silver,.205,c.point(u,v,1),eye)
      const end=c.point(x+(side?sign*10:0),y+(side?0:sign*10),height)
      c.wire(lacquer,.18,eye,end)
      c.wire(c.copper,.15,eye,seat)
    }
  }
  for(let i=0;i<23;i++) toroid(146+i*22.17,262)
  for(const [x,y] of [[119,218],[120,181],[121,144],[662,190],[661,135],[660,80]]) {
    toroid(x,y,true)
  }

  // Separate varnished conductors pass through the centre of the rings.
  // The angular offset disperses the red highlights through the darker loom.
  const shades=[enamel,lacquer,material(0x87170b,.22,.24),ferrite]
  for(let i=0;i<19;i++) {
    const a=i*2.39996,r=Math.sqrt(i+.55)*.302
    const offset=Math.sin(a)*r/c.pitch, z=height+Math.cos(a)*r
    const path=[
      [122+offset,123,2],[121+offset,136,z],[120+offset,182,z],[119+offset,220,z],
      [120+offset,239,z],[124+offset,252-offset,z],[133+offset,260-offset,z],
      [146,262-offset,z],[244,262-offset,z-.13],[373,262-offset,z],
      [508,262-offset,z+.15],[630,262-offset,z],[643,260-offset,z],
      [654+offset,253-offset,z],[661+offset,240,z],[662+offset,206,z],
      [661+offset,136,z],[660+offset,77,z],[659+offset,55,z],[658+offset,44,2]
    ].map(p=>c.point(...p))
    for(let j=1;j<path.length;j++) c.wire(shades[i%4],.235,path[j-1],path[j])
  }
  // Dark lacing ties are particularly visible along the short returns.
  for(const [x,y] of [[120,162],[119,202],[662,163],[661,107],[660,61]]) {
    c.put(bind,resin,c.point(x,y,height),unit,c.axle)
  }
  for(const x of [119,661]) {
    const top=x===119?124:45
    c.put(c.cube,resin,c.point(x,(top+233)*.5,1.48),new V(3.94,(233-top)*c.pitch,1.32))
  }
}
const Z = new V(0,0,1)
