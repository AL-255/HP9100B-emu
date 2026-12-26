// Exercise the artwork used for the 3D textures without a browser.
// A geometric regression test cannot establish electrical connectivity.
import assert from 'node:assert/strict'
import { mock } from 'node:test'
import { Group } from 'three'
import { LogicCard, addLogic } from './logic.js'
import { addBackplane } from './backplane.js'
import { addMemory } from './memory.js'

// Three's texture constructors only need a canvas. Geometry comes from
// LogicCard.art, including custom face drawing such as the B11 land groups.
function image(w,h) {
  return {width:w,height:h,data:new Uint8ClampedArray(Math.floor(w)*Math.floor(h)*4)}
}
function canvas() {
  // On the two memory cards the canvas transform marks the start of
  // each face. All strokes and drill centres arrive in millimetres.
  const faces=[]
  let face,points,centre
  const ctx = new Proxy({
    setTransform() {
      face={paths:[],pads:[],lands:[],fingers:[],bodies:[]}
      faces.push(face)
    },
    beginPath(){points=[]},
    moveTo(x,y){points=[[x,y]]},
    lineTo(x,y){points?.push([x,y])},
    stroke(){if(face && points?.length) face.paths.push({points,width:this.lineWidth})},
    arc(x,y,r){
      if(r===.88) face?.pads.push([x,y])
      if([.88,1.02,1.065,1.31].includes(r)) face?.lands.push([x,y,r])
    },
    translate(x,y){centre=[x,y]},
    roundRect(x,y,w,h){
      // Only the innermost footprint of a can or the core module
      // can obscure a run. Ignore the soft shadow around it.
      if(!face || !centre)return
      if(w===h && w===5.04) face.bodies.push([centre,2.49])
      if(w===57 && h>90) face.bodies.push([centre,w/2,h/2])
    },
    fillRect(x,y,w,h){if(w>2 && w<3) face?.fingers.push([x,y,w,h])},
    createImageData:image, getImageData:(_x,_y,w,h)=>image(w,h),
    createLinearGradient:()=>({addColorStop(){}}),
    createRadialGradient:()=>({addColorStop(){}})
  }, {get:(o,k)=>o[k] ?? (()=>{})})
  return {width:0,height:0,faces,getContext:()=>ctx}
}
function build() {
  const frame=new Group()
  const document=globalThis.document
  const finish=mock.method(LogicCard.prototype,'finish')
  try {
    globalThis.document={createElement:canvas}
    addLogic(frame)
    addBackplane(frame)
    const byId=new Map(finish.mock.calls.map(({this:card})=>[card.part.userData.card.id,card]))
    // B5 is a distinct object sharing the same substrate and foil as B2.
    const twin=frame.children.find(c=>c.userData.card?.id==='B5')
    const left=byId.get('B2').part
    assert.ok(twin && twin!==left,'Missing separate B5')
    const substrate=left.children.findLast(c=>c.isMesh && c.material?.map && c.geometry.type==='ExtrudeGeometry')
    assert.ok(substrate && twin.children.some(c=>c.geometry===substrate.geometry && c.material===substrate.material),
      'B2 and B5 must share their etched substrate')
    addMemory(frame)
    for(const id of ['B3','B4']) {
      const part=frame.children.find(c=>c.userData.card?.id===id)
      const faces=part.children.find(c=>c.material?.map?.image.faces?.length===2).material.map.image.faces
      const [rear,front]=faces
      assert.equal(front.fingers.length,id==='B3'?64:59,id+' connector count')
      assert.deepEqual(front.fingers,rear.fingers,id+' connector registration')
      assert.ok(front.pads.length>500,id+' missing solder lands')
      assert.deepEqual(front.pads,rear.pads,id+' drill registration')
      for(const [i,[x,y]] of front.pads.entries()) {
        for(let j=0;j<i;j++) {
          const [u,v]=front.pads[j]
          assert.ok(Math.hypot(x-u,y-v)>=1.76,id+' overlapping lands '+i+' and '+j)
        }
      }
      assert.ok(front.paths.length>100 && rear.paths.length>100,id+' memory artwork missing')
      check(id+' front',front.paths)
      check(id+' rear',rear.paths)
      checkEnds(id+' front',front)
      checkEnds(id+' rear',rear)
    }
    return byId
  } finally {
    finish.mock.restore()
    if(document===undefined)delete globalThis.document
    else globalThis.document=document
  }
}

// A visible memory trace must end on a land or branch, or disappear
// beneath a package in the source view. Leave the buried portion unknown.
function checkEnds(label,{paths,lands,bodies,fingers}) {
  const segments=[]
  for(const run of paths) {
    const p=run.points
    for(let i=1;i<p.length;i++) segments.push([run,p[i-1],p[i]])
  }
  for(const [i,run] of paths.entries()) {
    for(const [x,y] of [run.points[0],run.points.at(-1)]) {
      const r=run.width/2
      if(fingers.some(([a,b,w,h])=>x>=a-r && x<=a+w+r && y>=Math.min(b,b+h)-r && y<=Math.max(b,b+h)+r))continue
      if(lands.some(([u,v,s])=>Math.hypot(x-u,y-v)<=r+s))continue
      if(bodies.some(([[u,v],w,h])=>h ? Math.abs(x-u)<w && Math.abs(y-v)<h : Math.hypot(x-u,y-v)<w))continue
      if(segments.some(([other,[a,b],[c,d]])=>{
        if(other===run)return false
        const u=c-a,v=d-b
        const t=Math.min(1,Math.max(0,((x-a)*u+(y-b)*v)/(u*u+v*v||1)))
        return Math.hypot(x-a-u*t,y-b-v*t)<=r+other.width/2
      }))continue
      failures.push(label+' '+i+' open end at '+x.toFixed(2)+', '+y.toFixed(2))
    }
  }
}

// Record strokes after projection to board millimetres. Reset the atlas
// offset so both faces can be compared with the same pad coordinates.
function artwork(card,side) {
  const strokes=[]
  let sx=1,sy=1,tx=0,ty=side?-(card.height+4):0,stack=[],paths=[]
  const point=(x,y)=>[tx+x*sx,ty+y*sy]
  const ctx=canvas().getContext()
  Object.assign(ctx,{
    save(){stack.push([sx,sy,tx,ty])},
    restore(){[sx,sy,tx,ty]=stack.pop()},
    translate(x,y){tx+=sx*x;ty+=sy*y},
    scale(x,y){sx*=x;sy*=y},
    beginPath(){paths=[]},
    moveTo(x,y){paths.push([point(x,y)])},
    lineTo(x,y){paths.at(-1).push(point(x,y))},
    stroke(){for(const points of paths)strokes.push({points,width:this.lineWidth*Math.abs(sx)})}
  })
  card.art(ctx,!!side,true)
  assert.equal(stack.length,0,'Unbalanced canvas state')
  return strokes
}
const cross=(x,y,u,v)=>x*v-y*u
function hit(a,b,c,d) {
  const x=b[0]-a[0],y=b[1]-a[1],u=d[0]-c[0],v=d[1]-c[1]
  const det=cross(x,y,u,v)
  if(Math.abs(det)<1e-10)return
  const t=cross(c[0]-a[0],c[1]-a[1],u,v)/det
  const s=cross(c[0]-a[0],c[1]-a[1],x,y)/det
  // T-junctions, shared vertices and turns on the same line are valid.
  // B1/B2's perspective correction changes the position of an interior
  // point on a long straight segment by a fraction of a micron. Use a
  // metric tolerance, so a long segment can still fail near its end.
  if(Math.min(t,1-t)*Math.hypot(x,y)<=.001 || Math.min(s,1-s)*Math.hypot(u,v)<=.001)return
  return [a[0]+x*t,a[1]+y*t]
}
function inside([x,y],polygon) {
  let odd=false
  for(let i=0,j=polygon.length-1;i<polygon.length;j=i++){
    const [u,v]=polygon[i],[a,b]=polygon[j]
    if((v>y)!==(b>y) && x<(a-u)*(y-v)/(b-v)+u)odd=!odd
  }
  return odd
}
assert.deepEqual(hit([0,0],[4,4],[0,4],[4,0]),[2,2])
assert.equal(hit([0,0],[4,4],[2,2],[0,4]),undefined)
assert.equal(hit([0,0],[4,4],[4,4],[8,8]),undefined)
assert.equal(hit([0,0],[200,0],[199.9999,-5],[199.9999,5]),undefined)
assert.ok(hit([0,0],[200,0],[199.99,-5],[199.99,5]))
const failures=[]
const boards=build()
const fingersByCard={B1:59,B2:66,B12:18,B13:36,B14:36}
const hasRearRoutes=new Set(['B12','B13','B14'])
for(const id of ['B1','B2','B8','B9','B11','B12','B13','B14']) {
  const card=boards.get(id)
  assert.ok(card,'Missing '+id)
  const project=([x,y])=>{
    const p=card.point(x,y)
    return [p.x,card.height-p.y]
  }
  const outline=card.outline.map(project)
  const pads=[...card.pads,...card.vias].map(project)
  const fingers=card.contact.map(([x,y,w,h])=>{
    const [u,v]=project([x,y]),px=u+w*card.pitch,py=v+h*card.pitch
    return [Math.min(u,px),Math.max(u,px),Math.min(v,py),Math.max(v,py)]
  })
  if(id in fingersByCard) assert.equal(fingers.length,fingersByCard[id],id+' finger count')
  assert.ok(fingers.flat().every(Number.isFinite),id+' invalid edge geometry')
  assert.ok(pads.flat().every(Number.isFinite),id+' invalid pad centre')
  const planes=card.planes.map(p=>p.map(project))
  for(const side of [0,1]) {
    const label=(id==='B2'?'B2/B5':id)+(side?' rear':' front')
    const paths=artwork(card,side)
    if(!side || hasRearRoutes.has(id))assert.ok(paths.length>0,label+' has no foil')
    assert.ok(paths.length>=card.routes[side].length,label+' missing rendered tracks')
    check(label,paths,outline,pads,fingers,side ? [] : planes)
  }
}

function check(label,paths,outline,pads=[],fingers=[],planes=[]) {
  const segments=[]
  for(const [i,{points,width}] of paths.entries()){
    assert.ok(width>0&&Number.isFinite(width),label+' invalid width '+i)
    assert.ok(points.length>=2 && points.flat().every(Number.isFinite),label+' invalid path '+i)
    for(let j=1;j<points.length;j++)segments.push({i,j,a:points[j-1],b:points[j]})
  }
  let n=0,shared=0
  for(let i=0;i<segments.length;i++)for(let j=0;j<i;j++) {
    const a=segments[i],b=segments[j]
    const p=hit(a.a,a.b,b.a,b.b)
    if(!p || (outline && !inside(p,outline)))continue
    const [x,y]=p
    if(pads.some(([u,v])=>Math.hypot(x-u,y-v)<=.86)
      ||fingers.some(([x1,x2,y1,y2])=>x>=x1&&x<=x2&&y>=y1&&y<=y2)
      ||planes.some(poly=>inside(p,poly))) {
      shared++
      continue
    }
    const describe=s=>'#'+s.i+' '+[s.a,s.b].map(pair=>'('+pair.map(v=>v.toFixed(2)).join(',')+')').join('–')
    failures.push(label+' '+x.toFixed(2)+', '+y.toFixed(2)+' mm   '+describe(a)+' × '+describe(b))
    n++
  }
  console.log(label+': '+paths.length+' paths, '+shared+' covered, '+n+' crossings')
}
for(const issue of failures)console.error(issue)
assert.equal(failures.length,0,'PCB geometry regressions')
