import * as THREE from 'three'
import { deckY, deckZ, socketFloor } from './rack.js'
import { group, material, mesh, plate, texture } from './parts.js'
import { drawLaminate, etchedFinish } from './pcb.js'

// Register the two banks in PA4TIM's 9100DRgatearray against the five
// card slots. The row centres in the 800 px original are ~6.58 px apart.
// Each entry is a column centre and, for the four dark bands, a resistor.
const columns = [
  [-104.5],[-88.5,true],[-72.5],[-56.5,true],[-40.5],[-24.5],[-8.5],[7.5],
  [73.6],[91.3,true],[109],[126.7,true],[144.4]
]
const slots = [-146,-126,22,38,56]
const banks = [-68,69]
const halfLead = 6.15

function sites(draw) {
  for (const [x,resistor] of columns) {
    for (let j=0;j<84;j++) {
      // Short final column and two interruptions visible beside the strap.
      const occupied = !((x === 144.4 && j >= 81) || (x === -56.5 && (j === 8 || j === 9)))
      draw(x,(j-41.5)*2.965,resistor,occupied)
    }
  }
}

// A two-face atlas prevents the component markings and contact shadows
// from reappearing on the solder side. The middle strip is the sawn edge.
function laminate(gate) {
  const panel = new THREE.BoxGeometry(356,1.4,266)
  const {position,normal,uv} = panel.attributes
  for (let i=0;i<position.count;i++) {
    const ny = normal.getY(i)
    const v = ny===0 ? 268 : (ny>0 ? 133 : 403)+position.getZ(i)
    uv.setXY(i,(position.getX(i)+178)/356,1-v/536)
  }
  const surface=material(0xffffff,1,1)
  surface.map=texture(1424,2144,ctx=>{
    ctx.scale(4,4)
    ctx.fillStyle='#96733e'
    ctx.fillRect(0,0,356,536)
    for (const back of [false,true]) {
      ctx.save()
      if(back) ctx.translate(0,270)
      drawLaminate(ctx,356,266,back)
      ctx.fillStyle=back?'#45321bdb':'#33221de3'
      ctx.fillRect(0,0,356,266)
      ctx.translate(178,133)
      // Only the longitudinal runs visible through the resin in
      // 9100multilayerPCB are indicated. The signal layers are buried.
      if(!back) {
        for (const [x,r] of columns) {
          ctx.fillStyle='#1d18175e'
          ctx.fillRect(x-7,-124,14,248)
          for(const dx of (r?[-3.1,-2.3,2.45]:[-3.55,-2.24,2.5,3.58])) {
            ctx.fillStyle='#c193565d'
            ctx.fillRect(x+dx,-124,.49,248)
          }
        }
        for(const x of slots) for(const z of banks) {
          ctx.fillStyle='#171218b8'
          ctx.fillRect(x-5.3,z-39,10.6,78)
        }
      }
      function ring(x,z,r,color) {
        ctx.beginPath()
        ctx.arc(x,z,r,0,2*Math.PI)
        ctx.fillStyle=color
        ctx.fill()
      }
      sites((x,z,r,occupied)=>{
        if(occupied && !back) {
          const w=r?3.5:2.25
          ctx.fillStyle='#0f0909bd'
          ctx.fillRect(x-w,z-1.02,w*2,2.48)
          ctx.fillRect(x-halfLead,z+.13,halfLead*2,.48)
        }
        for(const sign of [-1,1]){
          const u=x+sign*halfLead
          ring(u,z,1.19,'#251c17')
          ring(u,z,1.01,'#c09760')
          ring(u,z,occupied ? .78:.49,'#342015')
        }
      })
      if(back) for(const x of slots) for(const z of banks) {
        for(const side of [-1,1]) for(let i=0;i<22;i++) {
          ring(x+side*2.26,z+(i-10.5)*3.14,1.08,'#c2995f')
        }
      }
      if(!back) {
        ctx.fillStyle='#edcf85'
        ctx.font='bold 2.9px monospace'
        ctx.rotate(Math.PI/2)
        ctx.fillText('A6   MADE IN U.S.A.',-16,-54)
        ctx.font='bold 2.2px monospace'
        for (const [i,[x]] of columns.entries()) ctx.fillText(''+(i+1),-129,-x+.7)
        for(const [z,legend] of [[-14,'40'],[15,'50'],[103,'80']]) ctx.fillText(legend,z,-60)
      }
      ctx.restore()
    }
  })
  // Pack the small annular lands separately from the matte laminate.
  // Use identical atlas origins for the colour, relief and PBR channels.
  etchedFinish(surface,texture(712,1072,ctx=>{
    ctx.scale(2,2)
    ctx.fillStyle='#008b22'
    ctx.fillRect(0,0,356,536)
    for (const back of [false,true]) {
      ctx.save()
      ctx.translate(178,back?403:133)
      ctx.fillStyle='#ff56ba'
      ctx.beginPath()
      function pad(x,z) {
        ctx.moveTo(x+1.02,z)
        ctx.arc(x,z,1.02,0,2*Math.PI)
      }
      sites((x,z)=>{
        pad(x-halfLead,z)
        pad(x+halfLead,z)
      })
      if(back) for(const x of slots) for(const z of banks) {
        for(const side of [-1,1]) for(let i=0;i<22;i++) {
          pad(x+side*2.26,z+(i-10.5)*3.14)
        }
      }
      ctx.fill()
      ctx.restore()
    }
  }))
  mesh(gate,panel,surface)
}

// Turned glass and carbon packages. Project the bands along the actual
// axis so that the ferrules and cathode rings follow the curved shoulders.
function axial(resistor) {
  const profile = resistor ? [
    [0,-3.53],[.8,-3.53],[1,-3.28],[1.03,-2.73],[.94,-2.32],
    [.94,2.32],[1.03,2.73],[1,3.28],[.8,3.53],[0,3.53]
  ] : [
    [0,-2.24],[.49,-2.24],[.78,-1.94],[.86,-1.38],[.86,1.38],
    [.78,1.94],[.49,2.24],[0,2.24]
  ]
  const geometry = new THREE.LatheGeometry(profile.map(p=>new THREE.Vector2(...p)),10)
  const {uv,position} = geometry.attributes
  const length=2*profile.at(-1)[1]
  for(let i=0;i<uv.count;i++) uv.setY(i,.5+position.getY(i)/length)
  const mat=material(0xffffff,resistor ? .4:.17,resistor ? .08:.21)
  const bands = resistor ? [
    [0,'#746456'],[.06,'#44251a'],[.19,'#130f10'],[.28,'#472319'],
    [.36,'#291410'],[.46,'#482a21'],[.64,'#db9827'],[.73,'#3c241d'],
    [.84,'#160e0d'],[.9,'#523c2d'],[.97,'#786452']
  ] : [
    [0,'#b58b60'],[.1,'#4a281a'],[.16,'#843113'],[.29,'#a53d12'],
    [.5,'#813216'],[.61,'#351910'],[.66,'#151011'],[.79,'#4a1a10'],
    [.87,'#74472a'],[.94,'#bca680']
  ]
  mat.map=texture(4,128,(ctx,w,h)=>{
    for (const [t,color] of bands) {
      ctx.fillStyle=color
      ctx.fillRect(0,0,w,Math.round((1-t)*h))
    }
  })
  return [geometry,mat]
}

// The bent wire, fillets and clipped stubs repeat at every occupied site.
// Fitting the elbows to the drill pitch avoids free ends in a side view.
export function motherboard(frame) {
  const gate = group(frame,'B6 Diode logic motherboard',0,deckY,deckZ)
  gate.userData.card = {id:'B6',title:'Diode logic motherboard',face:'+Y',
    description:'Rows of diodes combine signals from the plug-in cards into logic gates. They drive the registers and help choose the next control step.'}
  laminate(gate)
  const batches = new Map()
  const pose = new THREE.Object3D()
  function put(shape,mat,x,y,z,w=1,h=1,d=1,rz=0,ry=0) {
    if(!batches.has(shape)) batches.set(shape,new Map())
    const types=batches.get(shape)
    if(!types.has(mat)) types.set(mat,[])
    pose.position.set(x,y,z)
    pose.scale.set(w,h,d)
    pose.rotation.set(0,ry,rz,'YXZ')
    pose.updateMatrix()
    types.get(mat).push(pose.matrix.clone())
  }
  const tin=material(0xbeb9a9,.34,.71)
  const alloy=material(0x9f9b8d,.48,.62)
  const dark=material(0x13100e,.53)
  const brass=material(0x9b8057,.38,.55)
  const gilt=material(0xefbd62,.28,.63)
  const green=material(0x115659,.38,.14)
  const rod=new THREE.CylinderGeometry(1,1,1,6)
  const cube=new THREE.BoxGeometry()
  const elbow=new THREE.TorusGeometry(.74,.21,6,4,Math.PI/2)
  const fillet = new THREE.LatheGeometry([
    [.82,0],[.72,.13],[.41,.28],[.25,.59],[.22,.68]
  ].map(p=>new THREE.Vector2(...p)),6)
  const diode=axial(false), carbon=axial(true)
  function joint(x,z) {
    put(fillet,tin,x,.7,z)
    put(fillet,tin,x,-.7,z,1,1,1,Math.PI)
    put(rod,tin,x,-1.43,z,.208,.46,.208)
  }
  sites((x,z,r,occupied)=>{
    if(!occupied) return
    const [shape,mat]=r?carbon:diode
    put(shape,mat,x,2.07,z,1,1,1,-Math.PI/2)
    put(rod,tin,x,2.07,z,.21,2*(halfLead-.74),.21,Math.PI/2)
    for(const side of [-1,1]) {
      const u=x+side*halfLead
      put(elbow,tin,u-side*.74,1.33,z,1,1,1,0,side<0?Math.PI:0)
      joint(u,z)
    }
  })

  // Punched metal retaining plates. The circular apertures and card slots
  // pass completely through these plates and expose the board below.
  for(const [c,w,pitch] of [[-136,36,10],[30,30,8]]) {
    const holes=[-122,-110,-19,-7,5,17,117].map(z=>[0,-z-2,7.5,7.5,3.74])
    for(const sign of [-1,1]) for(const z of banks) {
      holes.push([sign*pitch,-z-2,9.9,76.7,1.1])
    }
    plate(gate,alloy,w,256,1.52,.62,c,1.46,-2,.13,holes).rotation.x=-Math.PI/2
  }
  for(const x of [-164,162]) {
    plate(gate,alloy,12.7,256,1.31,.45,x,1.4,-2,.16).rotation.x=-Math.PI/2
    put(cube,brass,x+5.7,2.07,-2,.34,.14,252)
  }

  const nut=new THREE.CylinderGeometry(1,1,1,6)
  const boss=new THREE.CylinderGeometry(1,1,1,16)
  const spring=new THREE.TorusGeometry(.38,.15,6,5,Math.PI)
  // Five card positions, each with two 44-contact sockets. Split mouldings
  // leave the centre open so the connector tongue can actually seat inside.
  for(const x of slots) for(const z of banks) {
    const retained=x!==56
    // Keep the lips at the same height but recess the seat between
    // the two rows of contacts, just above the B6 laminate.
    put(cube,dark,x,socketFloor-.2,z,2.2,.4,75.7)
    for(const side of [-1,1]){
      if(retained) put(cube,brass,x+2.95*side,1.55,z,3.7,1.55,76.8)
      put(cube,dark,x+2.84*side,1.59,z,3.48,1.72,75.7)
      const u=x+2.26*side
      put(cube,green,x+4.03*side,4.92,z,1.14,5.1,76)
      put(cube,green,x+1.32*side,4.96,z,.54,4.94,70.5)
      put(cube,dark,u+side*.24,4.52,z,2.05,4.17,69.3)
      for(let i=0;i<=22;i++) {
        put(cube,green,u+side*.24,6.88,z+(i-11)*3.14,2.1,.98,.63)
      }
      for(let i=0;i<22;i++) {
        const v=z+(i-10.5)*3.14
        put(cube,gilt,u+side*.24,6.71,v,1.46,.23,1.86)
        put(cube,gilt,u+side*.4,7.05,v,.38,.75,1.82)
        put(spring,gilt,u-.22*side,7.05,v)
        put(cube,gilt,u-side*1.25,5.12,v,.2,4.15,1.42)
        joint(u,v)
      }
      const end=z+side*36.2
      // A notch at either end clears the shoulder of the upright card.
      for(const cheek of [-1,1]) put(cube,green,x+cheek*2.25,5.02,end,2.5,5.12,3)
      if(retained) {
        const v=z+side*41
        put(boss,brass,x,2.48,v,3.05,.52,3.05)
        put(nut,tin,x,3.14,v,2.63,.86,2.63)
        put(boss,alloy,x,3.65,v,1.66,.26,1.66)
        put(cube,dark,x,3.84,v,2.86,.13,.39,0,side*.61)
      }
    }
    if(!retained) for(const side of [-1,1]) {
      put(cube,green,x,2.65,z+side*40.25,8.6,3.7,6.25)
      put(boss,dark,x,4.49,z+side*40.25,1.61,.15,1.61)
    }
  }
  for(const [shape,types] of batches) for(const [mat,matrices] of types) {
    const parts=new THREE.InstancedMesh(shape,mat,matrices.length)
    matrices.forEach((m,i)=>parts.setMatrixAt(i,m))
    parts.castShadow=parts.receiveShadow=true
    gate.add(parts)
  }
}
