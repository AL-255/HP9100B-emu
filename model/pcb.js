// Build in the component plane of a single circuit card. Small parts are
// instanced per board, so a whole assembly can be picked and lit together.
import * as THREE from 'three'
import { group, material, mesh, texture } from './parts.js'

// A small repeat of uneven woven glass under tinted resin. The canvas
// transform supplied by each board maps millimetres to texture pixels.
export function drawLaminate(ctx,w,h,back=false) {
  const tile = document.createElement('canvas')
  const n = tile.width = tile.height = 84
  const brush = tile.getContext('2d',{willReadFrequently:true})
  const grain = brush.createImageData(n,n)
  const phase = Math.PI*2/n
  let seed = 9100
  for (let y=0;y<n;y++) {
    for (let x=0;x<n;x++) {
      seed = Math.imul(1664525,seed)+1013904223|0
      const weave = (x%4<2 ? 2:-2) + (y%4<2 ? 2:-2)
      const tint = weave + (seed>>29) + 3*Math.sin(phase*(x+2*y))
        + 2*Math.sin(phase*(4*x-y)) + Math.cos(phase*(x+7*y))
      const i = (y*n+x)*4
      grain.data[i] = (back?40:47)+tint
      grain.data[i+1] = (back?102:116)+tint
      grain.data[i+2] = (back?105:110)+tint
      grain.data[i+3] = 255
    }
  }
  brush.putImageData(grain,0,0)
  ctx.save()
  ctx.scale(1/6,1/6)
  ctx.fillStyle = ctx.createPattern(tile,'repeat')
  ctx.fillRect(0,0,w*6,h*6)
  ctx.restore()
}

// The RGB channels share registration on both faces. The red channel is
// relief in the etched foil, green roughness, blue metallic reflectance.
// Reuse the material's existing texture and mipmaps at every viewing scale.
export function etchedFinish(board,map) {
  map.colorSpace = THREE.NoColorSpace
  map.anisotropy = 6
  board.bumpMap = board.metalnessMap = board.roughnessMap = map
  board.bumpScale = .000067
}

// A dark contact edge falls away into a soft penumbra. Fill all bodies
// in one path per band so overlapping shadows in a crowded row don't
// repeatedly darken the same copper. Distances are in board millimetres.
export function contactShadows(ctx,footprints) {
  ctx.save()
  ctx.fillStyle = '#0c100e'
  for (const [spread,opacity] of [[0,.32],[.3,.27],[.62,.22],[.96,.17],
                                 [1.3,.13],[1.65,.09],[2,.05],[2.36,.025]]) {
    ctx.globalAlpha = opacity
    ctx.beginPath()
    footprints(spread)
    ctx.fill()
  }
  ctx.restore()
}

// Model the laminate and connector tongue together. Both sides, plus a
// strip of exposed glass at the sawn edge, share one sRGB texture.
function substrate(card,id,panels,pads,traces,shadows,printing,outline) {
  const minX = Math.min(...panels.map(([x,,w]) => x-w/2))
  const maxX = Math.max(...panels.map(([x,,w]) => x+w/2))
  const minY = Math.min(...panels.map(([,y,,h]) => y-h/2))
  const maxY = Math.max(...panels.map(([,y,,h]) => y+h/2))
  const w = maxX-minX, h = maxY-minY, density = w>150 ? 4:6
  const height = 2*h+4
  const finish = material(0xffffff,.39,.13)
  const drawing = document.createElement('canvas')
  drawing.width = w*density
  drawing.height = height*density
  const ctx = drawing.getContext('2d',{willReadFrequently:true})
  {
    ctx.scale(density,density)
    ctx.fillStyle = '#a3ac81'
    ctx.fillRect(0,0,w,height)
    for (const back of [false,true]) {
      ctx.save()
      if (back) ctx.translate(0,h+4)
      drawLaminate(ctx,w,h,back)
      // Aged amber resin on the deflection and high-voltage laminates.
      if (id==='A16' || id==='A20A2') {
        ctx.fillStyle = id==='A16'?'#907436a0':'#96804593'
        ctx.fillRect(0,0,w,h)
      }
      ctx.translate(-minX,maxY)
      ctx.scale(1,-1)
      ctx.lineCap = ctx.lineJoin = 'round'
      const copper = ctx.createLinearGradient(minX,minY,maxX,maxY)
      for (const [t,color] of [[0,'#c08d4b'],[.33,'#ebc982'],[.67,'#d4ab62'],[1,'#f7db94']]) {
        copper.addColorStop(t,color)
      }
      // These assemblies stay mounted in the lid and reader.
      // Solder points alone are visible on the undocumented rear.
      const runs = new Path2D()
      if (!back) for (const [x,y,u,v] of traces) {
        runs.moveTo(x,y)
        runs.lineTo(u,v)
      }
      ctx.lineWidth = .92
      ctx.strokeStyle = '#2528148c'
      ctx.stroke(runs)
      ctx.lineWidth -= .32
      ctx.strokeStyle = copper
      ctx.stroke(runs)
      for (const [x,y] of pads) {
        ctx.fillStyle = copper
        ctx.beginPath()
        ctx.arc(x,y,id==='A40' ? .84:1.02,0,2*Math.PI)
        ctx.fill()
      }
      if (!back) {
        contactShadows(ctx,spread => {
          for (const [x,y,rx,ry,a=0] of shadows) {
            ctx.moveTo(x+.18,y-.33)
            ctx.ellipse(x+.18,y-.33,rx+spread,ry+spread,a,0,2*Math.PI)
          }
        })
        ctx.fillStyle = '#f5d48a'
        ctx.textAlign = 'center'
        ctx.textBaseline = 'middle'
        for (const [text,x,y,size,angle] of printing) {
          ctx.save()
          ctx.translate(x,y)
          ctx.rotate(angle)
          ctx.scale(1,-1)
          ctx.font='bold '+size+'px sans-serif'
          ctx.fillText(text,0,0)
          ctx.restore()
        }
      }
      ctx.restore()
    }
  }
  finish.map = new THREE.CanvasTexture(drawing)
  finish.map.colorSpace = THREE.SRGBColorSpace
  finish.map.anisotropy = 8
  const sections = outline ? [[0,0,w,h]] : panels
  for (const [x,y,width,depth] of sections) {
    const geo = outline
      ? new THREE.ExtrudeGeometry(new THREE.Shape(outline.map(([x,y])=>new THREE.Vector2(x,y))),
        {depth:1.44,bevelEnabled:true,bevelSize:.08,bevelThickness:.08,bevelSegments:1}).translate(0,0,-.72)
      : new THREE.BoxGeometry(width,depth,1.6)
    const {position,normal,uv} = geo.attributes
    for (let i=0;i<uv.count;i++) {
      const nz = normal.getZ(i)
      const pixelY = Math.abs(nz)>.9 ? maxY-y-position.getY(i)+(nz<0?h+4:0) : h+2
      uv.setXY(i,(position.getX(i)+x-minX)/w,1-pixelY/height)
    }
    mesh(card,geo,finish,x,y,-.8)
  }
}

export function circuit(parent,id,title) {
  const card = group(parent,id+' '+title)
  const square = new THREE.BoxGeometry()
  const round = new THREE.CylinderGeometry(1,1,1,16)
  const small = new THREE.CylinderGeometry(1,1,1,6)
  // Round the rolled rims and shoulders in the section itself. All parts
  // with the same profile share the same geometry on a board.
  const turned = (section,n=12) => new THREE.LatheGeometry(
    section.map(([r,y]) => new THREE.Vector2(r,y)),n)
  const joint = turned([[.79,0],[.68,.22],[.33,.39],[.25,.66],[0,.7]],6)
  const rolled = turned([[0,-.5],[.75,-.5],[.93,-.47],[1,-.4],[.94,-.3],
    [.945,-.2],[.945,.2],[.94,.3],[1,.4],[.93,.47],[.75,.5],[0,.5]],10)
  const axialBody = turned([[0,-.5],[.7,-.5],[.97,-.465],[1,-.41],
    [1,.41],[.97,.465],[.7,.5],[0,.5]],16)
  const disc = turned([[0,-.51],[.7,-.5],[.9,-.415],[.985,-.242],[1,0],
    [.985,.242],[.9,.415],[.7,.5],[0,.51]],28)
  const shell = turned([[0,0],[1,0],[1,.08],[.99,.14],[1,.19],
    [1,.89],[.98,.96],[.92,1],[0,1]],18)
  const band = new THREE.CylinderGeometry(1,1,1,16,1,true)
  const elbow = new THREE.TubeGeometry(new THREE.QuadraticBezierCurve3(
    new THREE.Vector3(0,-.57,0),new THREE.Vector3(),new THREE.Vector3(0,0,-.57)),4,.215,6)
  const printing = []
  let outline
  const panels = [], pads = [], traces = [], shadows = []
  const batches = new Map()
  const pose = new THREE.Object3D()
  function add(geometry,mat,x,y,z,w,h,d,rx,ry,rz) {
    if (!batches.has(mat)) batches.set(mat,new Map())
    const shapes = batches.get(mat)
    if (!shapes.has(geometry)) shapes.set(geometry,[])
    pose.position.set(x,y,z)
    pose.rotation.set(rx,ry,rz)
    pose.scale.set(w,h,d)
    pose.updateMatrix()
    shapes.get(geometry).push(pose.matrix.clone())
  }
  function finish() {
    substrate(card,id,panels,pads,traces,shadows,printing,outline)
    for (const [mat,shapes] of batches) {
      for (const [geometry,poses] of shapes) {
        const parts = new THREE.InstancedMesh(geometry,mat,poses.length)
        poses.forEach((matrix,i) => parts.setMatrixAt(i,matrix))
        parts.castShadow = parts.receiveShadow = true
        card.add(parts)
      }
    }
    return card
  }
  function block(mat,x,y,z,w,h,d,a=0) {
    add(square,mat,x,y,z,w,h,d,0,0,a)
  }
  function pin(mat,x,y,z,r,h,axis='z') {
    add(r<1.65?small:round,mat,x,y,z,r,h,r,axis==='z'?Math.PI/2:0,0,axis==='x'?Math.PI/2:0)
  }

  const foil = material(0xe4bb6e,.29,.57)
  const silver = material(0xc5c0ad,.32,.64)
  const tin = material(0xebeae6,.17,.7)
  const red = material(0xb7321d,.43)
  const black = material(0x28211f,.5)
  const sand = material(0xe5c89c)
  const green = material(0x7ab595,.5)
  const brown = material(0x78361e,.46)
  const glaze = material(0x9c2819,.28)
  const enamel = material(0xd5421e,.28)
  const oxide = material(0x7d2c21,.31)
  const epoxy = material(0xd0321d,.24)
  const nickel = material(0xbfb69f,.32,.71)
  // Fine machining marks under the lettering on the transistor envelopes.
  nickel.map = texture(64,64,ctx => {
    let seed=42
    const pixels = ctx.createImageData(64,64)
    for(let i=0; i<pixels.data.length; i+=4) {
      seed = Math.imul(1664525,seed)+1013904223|0
      pixels.data.fill(223+(seed>>26),i,i+3)
      pixels.data[i+3]=255
    }
    ctx.putImageData(pixels,0,0)
  })
  const pigment = [black,brown,red,material(0xe68122),material(0xf1c848),
    material(0x348464),material(0x3762af),material(0x72396d),material(0x8a8981),sand,foil]
  const paint = new Map()
  function legend(text,x,y,size=1.7,angle=0) {
    printing.push([text,x,y,size,angle])
  }
  function profile(points) { outline=points }
  function shade(...region) { shadows.push(region) }
  function laminate(x,y,w,h) {
    panels.push([x,y,w,h])
  }
  function finger(x,y,w,h) {
    // Worn bright streaks where the sprung connector wipes the plating.
    for (const side of [1,-1]) {
      const z = side===1 ? .065:-1.665
      block(foil,x,y,z,w,h,.14)
      block(silver,x,y,z+.08*side,w>h?w*.5:.08,w>h ? .08:h*.5,.03)
      const u = w>h?x-w*.38:x, v=w>h?y:y+h*.38
      pin(nickel,u,v,z+.085*side,.36,.045)
      pin(black,u,v,z+.114*side,.24,.048)
    }
  }
  // Simplified copper runs and plated feed-throughs, not a wiring diagram.
  function track(...points) {
    for(let i=0;i<points.length-2;i+=2) traces.push(points.slice(i,i+4))
  }
  function pad(x,y) {
    pads.push([x,y])
    for (const side of [-1,1]) {
      add(joint,tin,x,y,side===1 ? 0:-1.6,1,1,1,side*Math.PI/2,0,0)
    }
  }
  // Screen ink follows the sleeve on axial capacitors. Transistor markings
  // sit on the slightly recessed cap at the top of each metal can.
  const top = new THREE.PlaneGeometry()
  const sleeve = new THREE.CylinderGeometry(1,1,1,16,1,true,-.87,1.74)
  const uv = sleeve.attributes.uv
  for (let i=0; i<uv.count; i++) uv.setXY(i,uv.getY(i),1-uv.getX(i))
  function ink(text) {
    if (!paint.has(text)) {
      const mat = material(0x544633,.64)
      mat.map = texture(192,80,(ctx,w,h)=>{
        const lines = text.split('|')
        ctx.fillStyle = '#fff'
        ctx.font = '28px monospace'
        ctx.textAlign = 'center'
        ctx.textBaseline = 'middle'
        lines.forEach((line,i)=>ctx.fillText(line,w/2,h/2+(i-(lines.length-1)/2)*36,w-6))
      })
      mat.transparent = true
      mat.depthWrite = false
      paint.set(text,mat)
    }
    return paint.get(text)
  }
  function stamp(text,x,y,z,w,h,angle=0) {
    add(top,ink(text),x,y,z,w,h,1,0,0,angle)
  }

  const up = new THREE.Vector3(0,1,0)
  function link(mat,x,y,z,u,v,t,r=.215) {
    const axis = new THREE.Vector3(u-x,v-y,t-z)
    pose.quaternion.setFromUnitVectors(up,axis.clone().normalize())
    add(small,mat,(x+u)/2,(y+v)/2,(z+t)/2,r,axis.length(),r,
      pose.rotation.x,pose.rotation.y,pose.rotation.z)
  }

  function can(x,y,r=1.58,cap=epoxy,mark='') {
    const large = r>2.8
    const h=large ? r*1.36 : 2.45
    const base=large ? 2.1:1.66
    const a = x*1.73+y*.52
    shade(x,y,r+.38,r+.38)
    // Angled TO-package leads and indexing tab.
    for (let i=-1;i<=1;i++) {
      const dx=Math.sin(a+i*1.87), dy=Math.cos(a+i*1.87)
      const u=x+dx*(r+.43), v=y+dy*(r+.43)
      pad(u,v)
      link(nickel,u,v,.34,x+dx*r*.67,y+dy*r*.67,base)
    }
    pin(nickel,x,y,base-.28,r+.36,.59)
    block(nickel,x+r*Math.cos(a),y+r*Math.sin(a),base-.28,1.5,.82,.5,a)
    add(shell,large||cap===silver?nickel:black,x,y,base,r,h,r,Math.PI/2,0,0)
    if (cap===epoxy || cap===red) {
      pin(silver,x,y,base+h-.2,r+.025,.29)
      add(shell,epoxy,x,y,base+h-.12,r*.95,.47,r*.95,Math.PI/2,0,0)
    } else if (mark) {
      stamp(mark,x,y,base+h+.085,r*1.54,r*.99,a)
    }
  }

  function axial(x,y,mat=sand,length=6,r=1,axis='y',bands=true,span=length+3,mark='') {
    const z = r+.83
    const a=axis==='x' ? -Math.PI/2 : axis==='y' ? 0 : axis
    const u=-Math.sin(a), v=Math.cos(a)
    shade(x,y,r*1.15,length*.6,a)
    add(bands&&mat!==black ? rolled:axialBody,mat,x,y,z,r,length,r,0,0,a)
    add(small,silver,x,y,z,.215,span-1.1,.215,0,0,a)
    for (const side of [-1,1]) {
      const dx=u*side, dy=v*side
      const ex=x+dx*span*.5, ey=y+dy*span*.5
      add(elbow,silver,ex,ey,z,1,1,1,0,0,a+(side===1?0:Math.PI))
      pin(silver,ex,ey,(z-.55)/2,.215,z-.55)
      pad(ex,ey)
      if (mat===silver) add(band,nickel,x+dx*length*.41,y+dy*length*.41,z,r+.09,.39,r+.09,0,0,a)
    }
    if (bands) {
      const colors = Array.isArray(bands) ? bands : mat===black ? [silver] : [brown,black,red,foil]
      const stops=colors.length===5?[-.36,-.19,-.02,.15,.36]:[-.34,-.12,.095,.35]
      colors.forEach((color,i) => {
        const d = length*stops[i]
        const radius=r*(Math.abs(stops[i])>.28 || mat===black ? 1.028:.974)
        add(band,color,x+u*d,y+v*d,z,radius,Math.min(length*.108,.8),radius,0,0,a)
      })
    }
    if (mark) add(sleeve,ink(mark),x,y,z,r+.035,length*.72,r+.035,0,0,a)
  }

  function ceramic(mat,x,y,z,r,h,axis) {
    shade(x,y,axis==='x'?h*.7:r,axis==='x'?r:h*.7)
    add(disc,mat,x,y,z,r,h,r,0,0,axis==='x'?Math.PI/2:0)
  }

  // Four and five band resistor paint, specified in order from the leads.
  function resistor(x,y,code,axis='y',length=5.2,r=.96,mat=sand,span) {
    axial(x,y,mat,length,r,axis,[...code].map(c=>pigment[parseInt(c,11)]),span)
  }
  function diode(x,y,axis='y',length=4,r=.69,span,mat=black) {
    axial(x,y,mat,length,r,axis,[mat===black ? silver:black],span)
  }
  return { card,block,pin,laminate,profile,finger,track,pad,can,ceramic,axial,resistor,diode,
    stamp,legend,shade,link,finish,foil,silver,red,black,sand,green,brown,oxide,glaze,enamel,nickel }
}
