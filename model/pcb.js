// Build in the component plane of a single circuit card. Small parts are
// instanced per board, so a whole assembly can be picked and lit together.
import * as THREE from 'three'
import { group, material, mesh, texture } from './parts.js'

// A small repeat of uneven woven glass under tinted resin. The canvas
// transform supplied by each board maps millimetres to texture pixels.
export function drawLaminate(ctx,w,h,back=false) {
  const tile = document.createElement('canvas')
  const n = tile.width = tile.height = 84
  const brush = tile.getContext('2d')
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

// Model the laminate and connector tongue together. Both sides, plus a
// strip of exposed glass at the sawn edge, share one sRGB texture.
function substrate(card,panels,pads,traces,shadows) {
  const minX = Math.min(...panels.map(([x,,w]) => x-w/2))
  const maxX = Math.max(...panels.map(([x,,w]) => x+w/2))
  const minY = Math.min(...panels.map(([,y,,h]) => y-h/2))
  const maxY = Math.max(...panels.map(([,y,,h]) => y+h/2))
  const w = maxX-minX, h = maxY-minY, density = w>150 ? 4:6
  const height = 2*h+4
  const finish = material(0xffffff,.39,.13)
  finish.map = texture(w*density,height*density,ctx => {
    ctx.scale(density,density)
    ctx.fillStyle = '#a3ac81'
    ctx.fillRect(0,0,w,height)
    for (const back of [false,true]) {
      ctx.save()
      if (back) ctx.translate(0,h+4)
      drawLaminate(ctx,w,h,back)
      ctx.translate(-minX,maxY)
      ctx.scale(1,-1)
      ctx.lineCap = ctx.lineJoin = 'round'
      const copper = ctx.createLinearGradient(minX,minY,maxX,maxY)
      for (const [t,color] of [[0,'#c08d4b'],[.33,'#ebc982'],[.67,'#d4ab62'],[1,'#f7db94']]) {
        copper.addColorStop(t,color)
      }
      // Facing runs are mostly horizontal. At the back, join the lead
      // rows with angled tracks that terminate on the actual solder pads.
      const runs = new Path2D()
      for (const [x,y,u,v] of traces) {
        if (back && Math.abs(x-u)>7) continue
        runs.moveTo(x,y)
        runs.lineTo(u,v)
      }
      for (let i=0;i<pads.length;i++) {
        if (!back && i%3===1) continue
        const [x,y] = pads[i]
        let end, best = back ? 23:14
        for (const p of pads) {
          const dx = p[0]-x, dy = p[1]-y
          if (back ? dy<1.5 : dx<1.5) continue
          const cost = back ? dy+Math.abs(dx)*1.5 : dx+Math.abs(dy)*1.6
          if (cost<best) { best=cost; end=p }
        }
        if (!end) continue
        const dx=end[0]-x, dy=end[1]-y, d=Math.min(Math.abs(dx),Math.abs(dy))
        runs.moveTo(x,y)
        runs.lineTo(x+Math.sign(dx)*d,y+Math.sign(dy)*d)
        runs.lineTo(...end)
      }
      ctx.lineWidth = back ? 1.1:.92
      ctx.strokeStyle = '#2528148c'
      ctx.stroke(runs)
      ctx.lineWidth -= .32
      ctx.strokeStyle = copper
      ctx.stroke(runs)
      for (const [x,y] of pads) {
        ctx.fillStyle = copper
        ctx.beginPath()
        ctx.arc(x,y,1.05,0,2*Math.PI)
        ctx.fill()
      }
      if (!back) {
        // Soft ambient shadows immediately under the component bodies.
        ctx.fillStyle = '#161d21'
        for (const [x,y,rx,ry] of shadows) {
          for (let i=0;i<4;i++) {
            ctx.globalAlpha = .19-i*.035
            ctx.beginPath()
            ctx.ellipse(x+.23,y-.25,rx+i*.5,ry+i*.5,0,0,2*Math.PI)
            ctx.fill()
          }
        }
      }
      ctx.restore()
    }
  })
  for (const [x,y,width,depth] of panels) {
    const geo = new THREE.BoxGeometry(width,depth,1.6)
    const {position,normal,uv} = geo.attributes
    for (let i=0;i<uv.count;i++) {
      const nz = normal.getZ(i)
      const pixelY = nz ? maxY-y-position.getY(i)+(nz<0?h+4:0) : h+2
      uv.setXY(i,(position.getX(i)+x-minX)/w,1-pixelY/height)
    }
    mesh(card,geo,finish,x,y,-.8)
  }
}

export function circuit(parent,id,title,description,face) {
  const card = group(parent,id+' '+title)
  card.userData.card = {id,title,description,face}
  const square = new THREE.BoxGeometry()
  const round = new THREE.CylinderGeometry(1,1,1,16)
  const small = new THREE.CylinderGeometry(1,1,1,6)
  const joint = new THREE.CylinderGeometry(.24,.79,.63,8)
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
    substrate(card,panels,pads,traces,shadows)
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
  const silver = material(0xe1dccb,.26,.55)
  const tin = material(0xebeae6,.17,.7)
  const red = material(0xb7321d,.43)
  const black = material(0x28211f,.5)
  const sand = material(0xe5c89c)
  const green = material(0x7ab595,.5)
  const brown = material(0x773b24,.53)
  function laminate(x,y,w,h) {
    panels.push([x,y,w,h])
  }
  function finger(x,y,w,h) {
    // Worn bright streaks where the sprung connector wipes the plating.
    for (const side of [1,-1]) {
      const z = side===1 ? .065:-1.665
      block(foil,x,y,z,w,h,.14)
      block(silver,x,y,z+.08*side,w>h?w*.79:.13,w>h?.13:h*.8,.03)
    }
  }
  // Simplified copper runs and plated feed-throughs, not a wiring diagram.
  function track(x,y,toX,toY) {
    traces.push([x,y,toX,toY])
  }
  function pad(x,y) {
    pads.push([x,y])
    for (const side of [-1,1]) {
      add(joint,tin,x,y,side===1 ? .31:-1.91,1,1,1,side*Math.PI/2,0,0)
    }
  }
  function can(x,y,r=2,top=red) {
    const h=r*1.35
    shadows.push([x,y,r+.5,r+.5])
    pin(silver,x,y,.75,r+.38,1)
    pin(r>3?silver:black,x,y,1+h/2,r,h)
    pin(top,x,y,h+1,r-.2,.22)
    for (const dx of [-r*.75,r*.75]) pad(x+dx,y-.8*r)
    pad(x,y+.83*r)
  }
  function axial(x,y,mat=sand,length=6,r=1,axis='y',bands=true) {
    const z = r+.57
    shadows.push([x,y,axis==='x'?length*.63:r,axis==='y'?length*.63:r])
    pin(mat,x,y,z,r,length,axis)
    pin(silver,x,y,z,.27,length+3,axis)
    for (const side of [-1,1]) {
      const dx=axis==='x'?side:0, dy=axis==='y'?side:0
      const a=length/2+1.5
      pin(silver,x+a*dx,y+a*dy,z/2,.27,z,'z')
      pad(x+a*dx,y+a*dy)
      if (mat===silver) pin(silver,x+dx*length*.44,y+dy*length*.44,z,r+.15,.42,axis)
    }
    if (bands) {
      const colors = Array.isArray(bands) ? bands : mat===black ? [silver] : [brown,black,red,foil]
      colors.forEach((color,i) => {
        const d = length*[-.32,-.14,.04,.33][i]
        pin(color,x+(axis==='x'?d:0),y+(axis==='y'?d:0),z,r+.045,Math.min(length*.1,.75),axis)
      })
    }
  }
  return { card,block,pin,laminate,finger,track,pad,can,axial,finish,foil,silver,red,black,sand,green }
}
